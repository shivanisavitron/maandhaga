package com.maandhaga.service.impl;

import java.time.Instant;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.ChangePasswordRequest;
import com.maandhaga.dto.request.UpdateProfileRequest;
import com.maandhaga.dto.response.UserDto;
import com.maandhaga.entity.User;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.mapper.UserMapper;
import com.maandhaga.repository.RefreshTokenRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.service.AuthResult;
import com.maandhaga.service.ClientInfo;
import com.maandhaga.service.ProfileService;
import com.maandhaga.validation.IndianPhoneValidator;

@Service
public class ProfileServiceImpl implements ProfileService {

    private final UserRepository users;
    private final RefreshTokenRepository refreshTokens;
    private final PasswordEncoder passwordEncoder;
    private final SessionIssuer sessions;

    public ProfileServiceImpl(UserRepository users, RefreshTokenRepository refreshTokens,
            PasswordEncoder passwordEncoder, SessionIssuer sessions) {
        this.users = users;
        this.refreshTokens = refreshTokens;
        this.passwordEncoder = passwordEncoder;
        this.sessions = sessions;
    }

    @Override
    @Transactional(readOnly = true)
    public UserDto get(long userId) {
        return UserMapper.toDto(load(userId));
    }

    @Override
    @Transactional
    public UserDto update(long userId, UpdateProfileRequest request) {
        User user = load(userId);
        user.setName(request.name().trim());
        user.setPhone(IndianPhoneValidator.normalize(request.phone()));
        return UserMapper.toDto(users.save(user));
    }

    @Override
    @Transactional
    public AuthResult changePassword(long userId, ChangePasswordRequest request, ClientInfo client) {
        User user = load(userId);
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BadRequestException("INVALID_CURRENT_PASSWORD", "Current password is incorrect");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        users.saveAndFlush(user);
        refreshTokens.revokeAllForUser(userId, Instant.now());
        // revokeAllForUser clears the persistence context: reload before issuing the new session
        return sessions.start(load(userId), client);
    }

    private User load(long userId) {
        return users.findWithRolesById(userId).orElseThrow(() -> new NotFoundException("User not found"));
    }
}
