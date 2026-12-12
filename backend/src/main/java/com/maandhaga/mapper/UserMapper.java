package com.maandhaga.mapper;

import java.util.List;

import com.maandhaga.dto.response.AdminUserDto;
import com.maandhaga.dto.response.UserDto;
import com.maandhaga.entity.Role;
import com.maandhaga.entity.User;

/** Manual mapping; the user's roles must be loaded (fetch join / entity graph or inside a transaction). */
public final class UserMapper {

    private UserMapper() {
    }

    public static List<String> roleNames(User user) {
        return user.getRoles().stream().map(Role::getName).map(Enum::name).sorted().toList();
    }

    public static UserDto toDto(User user) {
        return new UserDto(user.getId(), user.getName(), user.getEmail(), user.getPhone(), roleNames(user),
                user.isEmailVerified(), user.getCreatedAt());
    }

    public static AdminUserDto toAdminDto(User user) {
        return new AdminUserDto(user.getId(), user.getName(), user.getEmail(), user.getPhone(), roleNames(user),
                user.getStatus(), user.isEmailVerified(), user.getLastLoginAt(), user.getCreatedAt());
    }
}
