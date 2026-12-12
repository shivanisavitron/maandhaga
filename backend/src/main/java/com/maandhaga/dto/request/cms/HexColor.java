package com.maandhaga.dto.request.cms;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.util.regex.Pattern;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;

/** A colour in #RRGGBB form. Null is valid (combine with NotBlank when required). */
@Documented
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = HexColor.Check.class)
public @interface HexColor {

    Pattern PATTERN = Pattern.compile("^#[0-9A-Fa-f]{6}$");

    String message() default "Must be a hex colour such as #252525";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};

    class Check implements ConstraintValidator<HexColor, String> {
        @Override
        public boolean isValid(String value, ConstraintValidatorContext context) {
            return value == null || PATTERN.matcher(value).matches();
        }
    }
}
