package com.maandhaga.service.impl;

import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.LoginRequest;
import com.maandhaga.dto.request.RegisterRequest;
import com.maandhaga.entity.PasswordResetToken;
import com.maandhaga.entity.RefreshToken;
import com.maandhaga.entity.Role;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.RoleName;
import com.maandhaga.entity.enums.UserStatus;
import com.maandhaga.exception.ApiException;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.exception.ConflictException;
import com.maandhaga.exception.ForbiddenException;
import com.maandhaga.exception.UnauthorizedException;
import com.maandhaga.repository.PasswordResetTokenRepository;
import com.maandhaga.repository.RefreshTokenRepository;
import com.maandhaga.repository.RoleRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.security.AuthProperties;
import com.maandhaga.security.SlidingWindowRateLimiter;
import com.maandhaga.security.TokenHasher;
import com.maandhaga.security.TooManyRequestsException;
import com.maandhaga.service.AuthResult;
import com.maandhaga.service.AuthService;
import com.maandhaga.service.ClientInfo;
import com.maandhaga.service.MailService;
import com.maandhaga.validation.IndianPhoneValidator;

@Service
public class AuthServiceImpl implements AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthServiceImpl.class);

    private static final String INVALID_RESET = "This password reset link is invalid or has expired";
    private static final String SESSION_EXPIRED = "Session expired. Please sign in again.";

    private final UserRepository users;
    private final RoleRepository roles;
    private final RefreshTokenRepository refreshTokens;
    private final PasswordResetTokenRepository resetTokens;
    private final PasswordEncoder passwordEncoder;
    private final SessionIssuer sessions;
    private final MailService mail;
    private final AuthProperties props;
    private final String appBaseUrl;
    private final SlidingWindowRateLimiter limiter;
    /** Compared against when the e-mail is unknown so response time does not reveal which e-mails exist. */
    private final String dummyHash;

    public AuthServiceImpl(UserRepository users, RoleRepository roles, RefreshTokenRepository refreshTokens,
            PasswordResetTokenRepository resetTokens, PasswordEncoder passwordEncoder, SessionIssuer sessions,
            MailService mail, AuthProperties props, @Value("${maandhaga.app.base-url}") String appBaseUrl) {
        this.users = users;
        this.roles = roles;
        this.refreshTokens = refreshTokens;
        this.resetTokens = resetTokens;
        this.passwordEncoder = passwordEncoder;
        this.sessions = sessions;
        this.mail = mail;
        this.props = props;
        this.appBaseUrl = appBaseUrl.endsWith("/") ? appBaseUrl.substring(0, appBaseUrl.length() - 1) : appBaseUrl;
        this.limiter = new SlidingWindowRateLimiter(
                Duration.ofMinutes(Math.max(props.getLoginWindowMinutes(), 60)));
        this.dummyHash = passwordEncoder.encode("not-a-real-password-" + TokenHasher.newToken());
    }

    // ------------------------------------------------------------------ register

    @Override
    @Transactional
    public AuthResult register(RegisterRequest request, ClientInfo client) {
        String email = normalizeEmail(request.email());
        if (users.existsByEmailIgnoreCase(email)) {
            throw new ConflictException("EMAIL_ALREADY_REGISTERED", "An account with this e-mail already exists");
        }
        Role customer = roles.findByName(RoleName.CUSTOMER)
                .orElseThrow(() -> new IllegalStateException("Role CUSTOMER is missing (seed migration not applied)"));
        User user = new User();
        user.setName(request.name().trim());
        user.setEmail(email);
        user.setPhone(IndianPhoneValidator.normalize(request.phone()));
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setStatus(UserStatus.ACTIVE);
        user.setRoles(new HashSet<>(Set.of(customer)));
        try {
            users.saveAndFlush(user);
        } catch (DataIntegrityViolationException e) {
            throw new ConflictException("EMAIL_ALREADY_REGISTERED", "An account with this e-mail already exists");
        }
        mail.sendWelcome(user.getEmail(), user.getName());
        return sessions.start(user, client);
    }

    // ------------------------------------------------------------------ login

    @Override
    @Transactional
    public AuthResult login(LoginRequest request, ClientInfo client) {
        String email = normalizeEmail(request.email());
        String ipKey = "login-ip:" + client.ip();
        String emailKey = "login-email:" + email;
        String pairKey = "login-pair:" + client.ip() + "|" + email;
        Duration window = Duration.ofMinutes(props.getLoginWindowMinutes());
        if (limiter.isLimited(pairKey, props.getLoginMaxFailuresPerIpEmail(), window)
                || limiter.isLimited(emailKey, props.getLoginMaxFailuresPerEmail(), window)
                || limiter.isLimited(ipKey, props.getLoginMaxFailuresPerIp(), window)) {
            throw new TooManyRequestsException("Too many failed sign-in attempts. Please try again later.");
        }

        User user = users.findWithRolesByEmailIgnoreCase(email).orElse(null);
        boolean passwordOk = passwordEncoder.matches(request.password(),
                user != null ? user.getPasswordHash() : dummyHash);
        if (user == null || !passwordOk) {
            limiter.record(pairKey);
            limiter.record(emailKey);
            limiter.record(ipKey);
            throw new UnauthorizedException("INVALID_CREDENTIALS", "Invalid e-mail or password");
        }
        if (user.getStatus() == UserStatus.BLOCKED) {
            throw new ForbiddenException("ACCOUNT_BLOCKED", "This account has been blocked. Please contact support.");
        }
        limiter.clear(pairKey);
        user.setLastLoginAt(Instant.now());
        users.save(user);
        return sessions.start(user, client);
    }

    // ------------------------------------------------------------------ refresh / logout

    @Override
    @Transactional(noRollbackFor = ApiException.class)
    public AuthResult refresh(String rawRefreshToken, ClientInfo client) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new UnauthorizedException("INVALID_REFRESH_TOKEN", SESSION_EXPIRED);
        }
        Instant now = Instant.now();
        RefreshToken token = refreshTokens.findForUpdateByTokenHash(TokenHasher.sha256(rawRefreshToken))
                .orElseThrow(() -> new UnauthorizedException("INVALID_REFRESH_TOKEN", SESSION_EXPIRED));

        if (token.getRevokedAt() != null) {
            if (token.getReplacedByHash() != null) {
                // A rotated token came back: somebody holds a copy of it. Kill the whole family.
                refreshTokens.revokeFamily(token.getFamilyId(), now);
                log.warn("Refresh token reuse detected for user {} (family {}); family revoked",
                        token.getUser().getId(), token.getFamilyId());
                throw new UnauthorizedException("REFRESH_TOKEN_REUSED",
                        "Session is no longer valid. Please sign in again.");
            }
            throw new UnauthorizedException("INVALID_REFRESH_TOKEN", SESSION_EXPIRED);
        }
        if (token.getExpiresAt().isBefore(now)) {
            throw new UnauthorizedException("INVALID_REFRESH_TOKEN", SESSION_EXPIRED);
        }

        Long userId = token.getUser().getId();
        User user = users.findWithRolesById(userId)
                .orElseThrow(() -> new UnauthorizedException("INVALID_REFRESH_TOKEN", SESSION_EXPIRED));
        if (user.getStatus() == UserStatus.BLOCKED) {
            refreshTokens.revokeAllForUser(userId, now);
            throw new ForbiddenException("ACCOUNT_BLOCKED", "This account has been blocked. Please contact support.");
        }

        AuthResult next = sessions.issue(user, token.getFamilyId(), client);
        token.setRevokedAt(now);
        token.setReplacedByHash(TokenHasher.sha256(next.refreshToken()));
        refreshTokens.save(token);
        return next;
    }

    @Override
    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            return;
        }
        refreshTokens.findByTokenHash(TokenHasher.sha256(rawRefreshToken))
                .ifPresent(t -> refreshTokens.revokeFamily(t.getFamilyId(), Instant.now()));
    }

    // ------------------------------------------------------------------ password reset

    @Override
    @Transactional
    public void forgotPassword(String rawEmail, ClientInfo client) {
        String email = normalizeEmail(rawEmail);
        Duration hour = Duration.ofHours(1);
        String ipKey = "forgot-ip:" + client.ip();
        String emailKey = "forgot-email:" + email;
        boolean throttled = limiter.isLimited(ipKey, props.getForgotMaxPerIp(), hour)
                || limiter.isLimited(emailKey, props.getForgotMaxPerEmail(), hour);
        limiter.record(ipKey);
        limiter.record(emailKey);
        if (throttled) {
            log.debug("forgot-password throttled for {}", client.ip());
            return; // same 200 response; no mail, no information
        }
        users.findByEmailIgnoreCase(email).ifPresent(user -> {
            if (user.getStatus() != UserStatus.ACTIVE) {
                return;
            }
            String raw = issuePasswordResetToken(user);
            mail.sendPasswordReset(user.getEmail(), user.getName(), appBaseUrl + "/reset-password?token=" + raw);
        });
    }

    @Override
    @Transactional
    public String issuePasswordResetToken(User user) {
        Instant now = Instant.now();
        resetTokens.invalidateAllForUser(user.getId(), now);
        String raw = TokenHasher.newToken();
        PasswordResetToken token = new PasswordResetToken();
        token.setUser(users.getReferenceById(user.getId()));
        token.setTokenHash(TokenHasher.sha256(raw));
        token.setExpiresAt(now.plus(Duration.ofMinutes(props.getResetTokenMinutes())));
        resetTokens.save(token);
        return raw;
    }

    @Override
    @Transactional
    public void resetPassword(String rawToken, String newPassword) {
        Instant now = Instant.now();
        PasswordResetToken token = resetTokens.findForUpdateByTokenHash(TokenHasher.sha256(rawToken.trim()))
                .orElseThrow(() -> new BadRequestException("INVALID_RESET_TOKEN", INVALID_RESET));
        if (token.getUsedAt() != null || token.getExpiresAt().isBefore(now)) {
            throw new BadRequestException("INVALID_RESET_TOKEN", INVALID_RESET);
        }
        Long userId = token.getUser().getId();
        User user = users.findById(userId)
                .orElseThrow(() -> new BadRequestException("INVALID_RESET_TOKEN", INVALID_RESET));
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        users.save(user);
        token.setUsedAt(now);
        resetTokens.save(token);
        resetTokens.invalidateAllForUser(userId, now);   // flushes the changes above
        refreshTokens.revokeAllForUser(userId, now);
    }

    // ------------------------------------------------------------------ helpers

    static String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }
}
