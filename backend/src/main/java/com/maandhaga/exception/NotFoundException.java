package com.maandhaga.exception;

import org.springframework.http.HttpStatus;

/** HTTP 404 (code NOT_FOUND by default). */
public class NotFoundException extends ApiException {

    public static final String DEFAULT_CODE = "NOT_FOUND";

    public NotFoundException(String message) {
        super(HttpStatus.NOT_FOUND, DEFAULT_CODE, message);
    }

    public NotFoundException(String code, String message) {
        super(HttpStatus.NOT_FOUND, code, message);
    }

    /** "Product not found" style helper. */
    public static NotFoundException of(String what) {
        return new NotFoundException(what + " not found");
    }
}
