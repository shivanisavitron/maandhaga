package com.maandhaga.validation;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

class ValidatorsTest {

    record PhoneDto(@IndianPhone String value) {
    }

    record PincodeDto(@IndianPincode String value) {
    }

    record PasswordDto(@StrongPassword String value) {
    }

    private static ValidatorFactory factory;
    private static Validator validator;

    @BeforeAll
    static void init() {
        factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @AfterAll
    static void close() {
        factory.close();
    }

    @ParameterizedTest
    @ValueSource(strings = { "9876543210", "6000000000", "+919876543210", "+91 9876543210", "+91-9876543210",
            "919876543210", "09876543210", " 9876543210 " })
    void acceptsIndianMobileNumbers(String phone) {
        assertThat(validator.validate(new PhoneDto(phone))).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = { "5876543210", "987654321", "98765432101", "abcdefghij", "+1 9876543210",
            "98765 43210", "0091 9876543210", "+91 12345 67890" })
    void rejectsInvalidPhones(String phone) {
        assertThat(validator.validate(new PhoneDto(phone))).hasSize(1);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = { "   " })
    void blankPhoneIsLeftToNotBlank(String phone) {
        assertThat(validator.validate(new PhoneDto(phone))).isEmpty();
    }

    @Test
    void phoneNormalizeReturnsTenDigits() {
        assertThat(IndianPhoneValidator.normalize("+91 98765 43210")).isNull(); // inner space not allowed
        assertThat(IndianPhoneValidator.normalize("+91-9876543210")).isEqualTo("9876543210");
        assertThat(IndianPhoneValidator.normalize("09876543210")).isEqualTo("9876543210");
        assertThat(IndianPhoneValidator.normalize("12345")).isNull();
        assertThat(IndianPhoneValidator.normalize(null)).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = { "110001", "400001", "560034", "999999" })
    void acceptsPincodes(String pin) {
        assertThat(validator.validate(new PincodeDto(pin))).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = { "011001", "12345", "1234567", "12a456", "110 001", "000000" })
    void rejectsPincodes(String pin) {
        assertThat(validator.validate(new PincodeDto(pin))).hasSize(1);
    }

    @ParameterizedTest
    @ValueSource(strings = { "Abcdef12", "Passw0rdOk", "ComplexP@ss1", "Zz9zzzzz" })
    void acceptsStrongPasswords(String pw) {
        assertThat(validator.validate(new PasswordDto(pw))).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = { "Abc1", "abcdefg1", "ABCDEFG1", "Abcdefgh", "12345678", "        " })
    void rejectsWeakPasswords(String pw) {
        assertThat(validator.validate(new PasswordDto(pw))).hasSize(1);
    }

    @Test
    void rejectsPasswordsOverBcryptLimit() {
        assertThat(validator.validate(new PasswordDto("Aa1" + "x".repeat(69)))).isEmpty(); // exactly 72 bytes
        assertThat(validator.validate(new PasswordDto("Aa1" + "x".repeat(70)))).hasSize(1);
    }

    @Test
    void nullPasswordIsLeftToNotBlank() {
        assertThat(validator.validate(new PasswordDto(null))).isEmpty();
    }
}
