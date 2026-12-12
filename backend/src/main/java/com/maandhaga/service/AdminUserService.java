package com.maandhaga.service;

import com.maandhaga.dto.request.CreateAdminUserRequest;
import com.maandhaga.dto.response.AdminUserDto;
import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.entity.enums.RoleName;
import com.maandhaga.entity.enums.UserStatus;

public interface AdminUserService {

    PageResponse<AdminUserDto> list(String query, RoleName role, UserStatus status, int page, int size);

    AdminUserDto get(long id);

    AdminUserDto createAdmin(CreateAdminUserRequest request);

    AdminUserDto changeRole(long actorId, long id, RoleName role);

    AdminUserDto changeStatus(long actorId, long id, UserStatus status);

    void resetPassword(long id, String newPassword);
}
