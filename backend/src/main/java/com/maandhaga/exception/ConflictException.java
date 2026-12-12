package com.maandhaga.exception;

import org.springframework.http.HttpStatus;

/** HTTP 409 (code CONFLICT by default), e.g. duplicate email or slug. */
public class ConflictException extends ApiException {

    public static final String DEFAULT_CODE = "CONFLICT";

    public ConflictException(String message) {
        super(HttpStatus.CONFLICT, DEFAULT_CODE, message);
    }

    public ConflictException(String code, String message) {
        super(HttpStatus.CONFLICT, code, message);
    }
}
