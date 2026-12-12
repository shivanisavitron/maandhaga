package com.maandhaga.service;

import com.maandhaga.dto.request.LoginRequest;
import com.maandhaga.dto.request.RegisterRequest;
import com.maandhaga.entity.User;

public interface AuthService {

    /** Creates a CUSTOMER, sends the welcome mail and signs the user in. */
    AuthResult register(RegisterRequest request, ClientInfo client);

    AuthResult login(LoginRequest request, ClientInfo client);

    /** Rotates the refresh token. Reuse of an already rotated token revokes its whole family. */
    AuthResult refresh(String rawRefreshToken, ClientInfo client);

    /** Revokes the session of the given refresh token; unknown or missing tokens are ignored. */
    void logout(String rawRefreshToken);

    /** Always completes silently, whether or not the e-mail belongs to an account. */
    void forgotPassword(String email, ClientInfo client);

    /** Single use; every refresh token of the user is revoked. */
    void resetPassword(String rawToken, String newPassword);

    /**
     * Creates a single-use, 30 minute reset token for the user (invalidating earlier ones) and returns the RAW token.
     * Used by forgot-password; also handy for tests.
     */
    String issuePasswordResetToken(User user);
}
