package com.maandhaga.service;

import com.maandhaga.dto.request.ChangePasswordRequest;
import com.maandhaga.dto.request.UpdateProfileRequest;
import com.maandhaga.dto.response.UserDto;

public interface ProfileService {

    UserDto get(long userId);

    UserDto update(long userId, UpdateProfileRequest request);

    /** Changes the password, revokes every refresh token and starts a fresh session for the caller. */
    AuthResult changePassword(long userId, ChangePasswordRequest request, ClientInfo client);
}
