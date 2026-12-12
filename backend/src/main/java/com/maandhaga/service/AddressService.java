package com.maandhaga.service;

import java.util.List;

import com.maandhaga.dto.request.AddressRequest;
import com.maandhaga.dto.response.AddressDto;

/** Every method is scoped to {@code userId}; another user's address is reported as 404. */
public interface AddressService {

    List<AddressDto> list(long userId);

    AddressDto create(long userId, AddressRequest request);

    AddressDto update(long userId, long addressId, AddressRequest request);

    void delete(long userId, long addressId);

    AddressDto setDefault(long userId, long addressId);
}
