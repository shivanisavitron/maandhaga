package com.maandhaga.exception;

import org.springframework.http.HttpStatus;

/** HTTP 401 (code UNAUTHORIZED by default), e.g. INVALID_CREDENTIALS, TOKEN_EXPIRED. */
public class UnauthorizedException extends ApiException {

    public static final String DEFAULT_CODE = "UNAUTHORIZED";

    public UnauthorizedException(String message) {
        super(HttpStatus.UNAUTHORIZED, DEFAULT_CODE, message);
    }

    public UnauthorizedException(String code, String message) {
        super(HttpStatus.UNAUTHORIZED, code, message);
    }
}
