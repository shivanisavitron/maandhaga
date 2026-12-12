package com.maandhaga.validation;

import java.util.regex.Pattern;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

public class IndianPhoneValidator implements ConstraintValidator<IndianPhone, CharSequence> {

    private static final Pattern PATTERN = Pattern.compile("^(?:\\+91[\\s-]?|91[\\s-]?|0)?([6-9]\\d{9})$");

    @Override
    public boolean isValid(CharSequence value, ConstraintValidatorContext context) {
        if (value == null || value.toString().isBlank()) {
            return true;
        }
        return PATTERN.matcher(value.toString().trim()).matches();
    }

    /** Returns the bare 10-digit number for a valid input, or null when invalid or blank. */
    public static String normalize(String value) {
        if (value == null) {
            return null;
        }
        var m = PATTERN.matcher(value.trim());
        return m.matches() ? m.group(1) : null;
    }
}
