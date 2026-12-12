package com.maandhaga.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.maandhaga.dto.request.ForgotPasswordRequest;
import com.maandhaga.dto.request.LoginRequest;
import com.maandhaga.dto.request.RegisterRequest;
import com.maandhaga.dto.request.ResetPasswordRequest;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.dto.response.AuthResponse;
import com.maandhaga.exception.ApiException;
import com.maandhaga.security.RefreshCookies;
import com.maandhaga.service.AuthResult;
import com.maandhaga.service.AuthService;
import com.maandhaga.service.ClientInfo;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Auth", description = "Registration, login, token refresh and password reset (public)")
@SecurityRequirements
public class AuthController {

    private final AuthService authService;
    private final RefreshCookies cookies;

    public AuthController(AuthService authService, RefreshCookies cookies) {
        this.authService = authService;
        this.cookies = cookies;
    }

    @Operation(summary = "Register a customer account and sign in")
    @PostMapping("/register")
    public ResponseEntity<ApiResponse<AuthResponse>> register(@Valid @RequestBody RegisterRequest request,
            HttpServletRequest http, HttpServletResponse response) {
        AuthResult result = authService.register(request, ClientInfo.from(http));
        cookies.write(response, result.refreshToken());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(result.response()));
    }

    @Operation(summary = "Sign in with e-mail and password")
    @PostMapping("/login")
    public ApiResponse<AuthResponse> login(@Valid @RequestBody LoginRequest request,
            HttpServletRequest http, HttpServletResponse response) {
        AuthResult result = authService.login(request, ClientInfo.from(http));
        cookies.write(response, result.refreshToken());
        return ApiResponse.ok(result.response());
    }

    @Operation(summary = "Rotate the refresh-token cookie and get a new access token")
    @PostMapping("/refresh")
    public ApiResponse<AuthResponse> refresh(HttpServletRequest http, HttpServletResponse response) {
        try {
            AuthResult result = authService.refresh(cookies.read(http), ClientInfo.from(http));
            cookies.write(response, result.refreshToken());
            return ApiResponse.ok(result.response());
        } catch (ApiException e) {
            cookies.clear(response);
            throw e;
        }
    }

    @Operation(summary = "Sign out: revoke the refresh token and clear the cookie")
    @PostMapping("/logout")
    public ApiResponse<Void> logout(HttpServletRequest http, HttpServletResponse response) {
        authService.logout(cookies.read(http));
        cookies.clear(response);
        return ApiResponse.ok();
    }

    @Operation(summary = "Request a password reset e-mail (always 200)")
    @PostMapping("/forgot-password")
    public ApiResponse<Void> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request,
            HttpServletRequest http) {
        authService.forgotPassword(request.email(), ClientInfo.from(http));
        return ApiResponse.ok();
    }

    @Operation(summary = "Set a new password with a reset token (single use)")
    @PostMapping("/reset-password")
    public ApiResponse<Void> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        authService.resetPassword(request.token(), request.newPassword());
        return ApiResponse.ok();
    }
}
