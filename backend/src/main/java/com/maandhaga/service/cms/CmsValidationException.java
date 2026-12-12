package com.maandhaga.service.cms;

import java.util.List;

import com.maandhaga.dto.response.ApiResponse.FieldError;

/**
 * Business-level validation failure with per-field messages. Rendered as 400 VALIDATION_FAILED with
 * {@code fieldErrors} by {@code CmsExceptionAdvice} (the shared handler drops field errors of ApiExceptions).
 */
public class CmsValidationException extends RuntimeException {

    private final transient List<FieldError> fieldErrors;

    public CmsValidationException(List<FieldError> fieldErrors) {
        super("Validation failed");
        this.fieldErrors = List.copyOf(fieldErrors);
    }

    public CmsValidationException(String field, String message) {
        this(List.of(new FieldError(field, message)));
    }

    public List<FieldError> getFieldErrors() {
        return fieldErrors;
    }
}
