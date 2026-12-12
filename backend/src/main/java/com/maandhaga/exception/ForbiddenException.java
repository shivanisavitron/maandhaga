package com.maandhaga.exception;

import org.springframework.http.HttpStatus;

/** HTTP 403 (code FORBIDDEN by default). */
public class ForbiddenException extends ApiException {

    public static final String DEFAULT_CODE = "FORBIDDEN";

    public ForbiddenException(String message) {
        super(HttpStatus.FORBIDDEN, DEFAULT_CODE, message);
    }

    public ForbiddenException(String code, String message) {
        super(HttpStatus.FORBIDDEN, code, message);
    }
}
