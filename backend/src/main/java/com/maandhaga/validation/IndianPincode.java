package com.maandhaga.validation;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

/** Indian PIN code: exactly 6 digits, first digit 1-9. Null and blank are valid. */
@Documented
@Constraint(validatedBy = IndianPincodeValidator.class)
@Target({ ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT, ElementType.METHOD })
@Retention(RetentionPolicy.RUNTIME)
public @interface IndianPincode {

    String message() default "Enter a valid 6-digit PIN code";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
