package com.maandhaga.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.maandhaga.entity.enums.AddressType;
import com.maandhaga.validation.IndianPhone;
import com.maandhaga.validation.IndianPincode;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** {@code type} defaults to HOME; {@code isDefault} defaults to false (the first address is always the default). */
public record AddressRequest(
        @NotBlank @Size(max = 120) String fullName,
        @NotBlank @IndianPhone String phone,
        @NotBlank @Size(max = 200) String line1,
        @Size(max = 200) String line2,
        @Size(max = 150) String landmark,
        @NotBlank @Size(max = 100) String city,
        @NotBlank @Size(max = 100) String state,
        @NotBlank @IndianPincode String pincode,
        AddressType type,
        @JsonProperty("isDefault") Boolean isDefault) {
}
