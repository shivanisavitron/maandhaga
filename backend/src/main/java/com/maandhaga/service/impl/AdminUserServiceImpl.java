package com.maandhaga.service.impl;

import java.time.Instant;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.CreateAdminUserRequest;
import com.maandhaga.dto.response.AdminUserDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.entity.Role;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.RoleName;
import com.maandhaga.entity.enums.UserStatus;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.exception.ConflictException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.mapper.UserMapper;
import com.maandhaga.repository.PasswordResetTokenRepository;
import com.maandhaga.repository.RefreshTokenRepository;
import com.maandhaga.repository.RoleRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.service.AdminUserService;
import com.maandhaga.validation.IndianPhoneValidator;

@Service
public class AdminUserServiceImpl implements AdminUserService {

    private final UserRepository users;
    private final RoleRepository roles;
    private final RefreshTokenRepository refreshTokens;
    private final PasswordResetTokenRepository resetTokens;
    private final PasswordEncoder passwordEncoder;

    public AdminUserServiceImpl(UserRepository users, RoleRepository roles, RefreshTokenRepository refreshTokens,
            PasswordResetTokenRepository resetTokens, PasswordEncoder passwordEncoder) {
        this.users = users;
        this.roles = roles;
        this.refreshTokens = refreshTokens;
        this.resetTokens = resetTokens;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<AdminUserDto> list(String query, RoleName role, UserStatus status, int page, int size) {
        String pattern = query == null || query.isBlank() ? null : "%" + query.trim().toLowerCase(Locale.ROOT) + "%";
        PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100),
                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        return PageResponse.of(users.search(pattern, status, role, pageable), UserMapper::toAdminDto);
    }

    @Override
    @Transactional(readOnly = true)
    public AdminUserDto get(long id) {
        return UserMapper.toAdminDto(load(id));
    }

    @Override
    @Transactional
    public AdminUserDto createAdmin(CreateAdminUserRequest request) {
        String email = AuthServiceImpl.normalizeEmail(request.email());
        if (users.existsByEmailIgnoreCase(email)) {
            throw new ConflictException("EMAIL_ALREADY_REGISTERED", "A user with this e-mail already exists");
        }
        User user = new User();
        user.setName(request.name().trim());
        user.setEmail(email);
        user.setPhone(IndianPhoneValidator.normalize(request.phone()));
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setStatus(UserStatus.ACTIVE);
        user.setRoles(new HashSet<>(Set.of(role(RoleName.ADMIN))));
        try {
            return UserMapper.toAdminDto(users.saveAndFlush(user));
        } catch (DataIntegrityViolationException e) {
            throw new ConflictException("EMAIL_ALREADY_REGISTERED", "A user with this e-mail already exists");
        }
    }

    @Override
    @Transactional
    public AdminUserDto changeRole(long actorId, long id, RoleName newRole) {
        User user = load(id);
        guardSelf(actorId, id);
        if (isSuperAdmin(user) && newRole != RoleName.SUPER_ADMIN) {
            guardLastSuperAdmin();
        }
        user.setRoles(new HashSet<>(Set.of(role(newRole))));
        return UserMapper.toAdminDto(users.saveAndFlush(user));
    }

    @Override
    @Transactional
    public AdminUserDto changeStatus(long actorId, long id, UserStatus status) {
        User user = load(id);
        guardSelf(actorId, id);
        if (status == UserStatus.BLOCKED && isSuperAdmin(user)) {
            guardLastSuperAdmin();
        }
        user.setStatus(status);
        users.saveAndFlush(user);
        if (status == UserStatus.BLOCKED) {
            refreshTokens.revokeAllForUser(id, Instant.now());
        }
        return UserMapper.toAdminDto(load(id));
    }

    @Override
    @Transactional
    public void resetPassword(long id, String newPassword) {
        User user = load(id);
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        users.saveAndFlush(user);
        Instant now = Instant.now();
        resetTokens.invalidateAllForUser(id, now);
        refreshTokens.revokeAllForUser(id, now);
    }

    private User load(long id) {
        return users.findWithRolesById(id).orElseThrow(() -> new NotFoundException("User not found"));
    }

    private Role role(RoleName name) {
        return roles.findByName(name).orElseThrow(() -> new IllegalStateException("Role " + name + " is missing"));
    }

    private static boolean isSuperAdmin(User user) {
        return user.getRoles().stream().anyMatch(r -> r.getName() == RoleName.SUPER_ADMIN);
    }

    private static void guardSelf(long actorId, long targetId) {
        if (actorId == targetId) {
            throw new BusinessRuleException("CANNOT_MODIFY_OWN_ACCOUNT", "You cannot change your own role or status");
        }
    }

    private void guardLastSuperAdmin() {
        if (users.countByRoles_Name(RoleName.SUPER_ADMIN) <= 1) {
            throw new BusinessRuleException("LAST_SUPER_ADMIN", "The last super admin cannot be demoted or blocked");
        }
    }
}
