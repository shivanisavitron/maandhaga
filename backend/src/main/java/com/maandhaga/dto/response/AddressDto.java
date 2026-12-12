package com.maandhaga.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.maandhaga.entity.enums.AddressType;

public record AddressDto(
        Long id,
        String fullName,
        String phone,
        String line1,
        String line2,
        String landmark,
        String city,
        String state,
        String pincode,
        AddressType type,
        @JsonProperty("isDefault") boolean isDefault) {
}
