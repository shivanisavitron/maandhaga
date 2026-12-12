package com.maandhaga.security;

import org.springframework.http.HttpStatus;

import com.maandhaga.exception.ApiException;

/** HTTP 429, code {@code TOO_MANY_ATTEMPTS}; mapped to the envelope by GlobalExceptionHandler. */
public class TooManyRequestsException extends ApiException {

    public TooManyRequestsException(String message) {
        super(HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_ATTEMPTS", message);
    }
}
