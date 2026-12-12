package com.maandhaga.exception;

import org.springframework.http.HttpStatus;

/** HTTP 422: a well-formed request that violates a business rule. The code is stable (e.g. OUT_OF_STOCK). */
public class BusinessRuleException extends ApiException {

    public BusinessRuleException(String code, String message) {
        super(HttpStatus.UNPROCESSABLE_ENTITY, code, message);
    }
}
