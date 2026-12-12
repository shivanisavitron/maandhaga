package com.maandhaga.exception;

import org.springframework.http.HttpStatus;

/** HTTP 400 (code BAD_REQUEST by default). */
public class BadRequestException extends ApiException {

    public static final String DEFAULT_CODE = "BAD_REQUEST";

    public BadRequestException(String message) {
        super(HttpStatus.BAD_REQUEST, DEFAULT_CODE, message);
    }

    public BadRequestException(String code, String message) {
        super(HttpStatus.BAD_REQUEST, code, message);
    }
}
