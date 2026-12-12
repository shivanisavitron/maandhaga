package com.maandhaga.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.ChangePasswordRequest;
import com.maandhaga.dto.request.UpdateProfileRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.AuthResponse;
import com.maandhaga.dto.response.UserDto;
import com.maandhaga.security.CurrentUser;
import com.maandhaga.security.RefreshCookies;
import com.maandhaga.service.AuthResult;
import com.maandhaga.service.ClientInfo;
import com.maandhaga.service.ProfileService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/me")
@Tag(name = "Profile", description = "The signed-in user's profile and password")
public class ProfileController {

    private final ProfileService profileService;
    private final RefreshCookies cookies;

    public ProfileController(ProfileService profileService, RefreshCookies cookies) {
        this.profileService = profileService;
        this.cookies = cookies;
    }

    @Operation(summary = "Current user")
    @GetMapping
    public ApiResponse<UserDto> me() {
        return ApiResponse.ok(profileService.get(CurrentUser.requireId()));
    }

    @Operation(summary = "Update name and phone (e-mail cannot be changed)")
    @PutMapping
    public ApiResponse<UserDto> update(@Valid @RequestBody UpdateProfileRequest request) {
        return ApiResponse.ok(profileService.update(CurrentUser.requireId(), request));
    }

    @Operation(summary = "Change password; all other sessions are signed out and a fresh session is returned")
    @PutMapping("/password")
    public ApiResponse<AuthResponse> changePassword(@Valid @RequestBody ChangePasswordRequest request,
            HttpServletRequest http, HttpServletResponse response) {
        AuthResult result = profileService.changePassword(CurrentUser.requireId(), request, ClientInfo.from(http));
        cookies.write(response, result.refreshToken());
        return ApiResponse.ok(result.response());
    }
}
