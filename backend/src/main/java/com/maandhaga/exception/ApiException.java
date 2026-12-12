package com.maandhaga.exception;

import org.springframework.http.HttpStatus;

/** Base of all expected, client-facing errors. Mapped to the ApiResponse envelope by GlobalExceptionHandler. */
public abstract class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final String code;

    protected ApiException(HttpStatus status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    protected ApiException(HttpStatus status, String code, String message, Throwable cause) {
        super(message, cause);
        this.status = status;
        this.code = code;
    }

    public HttpStatus getStatus() {
        return status;
    }

    /** Stable UPPER_SNAKE code clients can switch on. */
    public String getCode() {
        return code;
    }
}
