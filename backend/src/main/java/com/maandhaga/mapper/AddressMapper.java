package com.maandhaga.mapper;

import com.maandhaga.dto.response.AddressDto;
import com.maandhaga.entity.Address;

public final class AddressMapper {

    private AddressMapper() {
    }

    public static AddressDto toDto(Address a) {
        return new AddressDto(a.getId(), a.getFullName(), a.getPhone(), a.getLine1(), a.getLine2(), a.getLandmark(),
                a.getCity(), a.getState(), a.getPincode(), a.getType(), a.isDefaultAddress());
    }
}
