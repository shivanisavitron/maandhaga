package com.maandhaga.validation;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

/**
 * Indian mobile number: 10 digits starting 6-9, optionally prefixed by +91, 91 or 0 (spaces and hyphens allowed).
 * Null and blank are valid; combine with {@code @NotBlank} when required.
 */
@Documented
@Constraint(validatedBy = IndianPhoneValidator.class)
@Target({ ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT, ElementType.METHOD })
@Retention(RetentionPolicy.RUNTIME)
public @interface IndianPhone {

    String message() default "Enter a valid 10-digit Indian mobile number";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
