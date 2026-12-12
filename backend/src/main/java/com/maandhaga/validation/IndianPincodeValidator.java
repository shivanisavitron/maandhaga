package com.maandhaga.validation;

import java.util.regex.Pattern;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

public class IndianPincodeValidator implements ConstraintValidator<IndianPincode, CharSequence> {

    private static final Pattern PATTERN = Pattern.compile("^[1-9][0-9]{5}$");

    @Override
    public boolean isValid(CharSequence value, ConstraintValidatorContext context) {
        if (value == null || value.toString().isBlank()) {
            return true;
        }
        return PATTERN.matcher(value.toString()).matches();
    }
}
