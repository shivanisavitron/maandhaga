package com.maandhaga.service.impl;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.request.AddressRequest;
import com.maandhaga.dto.response.AddressDto;
import com.maandhaga.entity.Address;
import com.maandhaga.entity.enums.AddressType;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.mapper.AddressMapper;
import com.maandhaga.repository.AddressRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.service.AddressService;
import com.maandhaga.validation.IndianPhoneValidator;

@Service
public class AddressServiceImpl implements AddressService {

    static final int MAX_ADDRESSES = 20;

    private final AddressRepository addresses;
    private final UserRepository users;

    public AddressServiceImpl(AddressRepository addresses, UserRepository users) {
        this.addresses = addresses;
        this.users = users;
    }

    @Override
    @Transactional(readOnly = true)
    public List<AddressDto> list(long userId) {
        return addresses.findByUserIdOrderByDefaultAddressDescIdDesc(userId).stream().map(AddressMapper::toDto).toList();
    }

    @Override
    @Transactional
    public AddressDto create(long userId, AddressRequest request) {
        long count = addresses.countByUserId(userId);
        if (count >= MAX_ADDRESSES) {
            throw new BusinessRuleException("ADDRESS_LIMIT_REACHED",
                    "You can save up to " + MAX_ADDRESSES + " addresses");
        }
        boolean makeDefault = count == 0 || Boolean.TRUE.equals(request.isDefault());
        if (makeDefault) {
            addresses.clearDefaultForUser(userId);
        }
        Address address = new Address();
        address.setUser(users.getReferenceById(userId));
        address.setType(AddressType.HOME);
        apply(address, request);
        address.setDefaultAddress(makeDefault);
        return AddressMapper.toDto(addresses.save(address));
    }

    @Override
    @Transactional
    public AddressDto update(long userId, long addressId, AddressRequest request) {
        find(userId, addressId); // ownership check first
        boolean makeDefault = Boolean.TRUE.equals(request.isDefault());
        if (makeDefault) {
            addresses.clearDefaultForUser(userId); // detaches loaded entities, so load again below
        }
        Address address = find(userId, addressId);
        apply(address, request);
        if (makeDefault) {
            address.setDefaultAddress(true);
        }
        // isDefault=false on the current default is ignored: set another address as default instead
        return AddressMapper.toDto(addresses.save(address));
    }

    @Override
    @Transactional
    public void delete(long userId, long addressId) {
        Address address = find(userId, addressId);
        boolean wasDefault = address.isDefaultAddress();
        addresses.delete(address);
        addresses.flush();
        if (wasDefault) {
            addresses.findByUserIdOrderByDefaultAddressDescIdDesc(userId).stream().findFirst().ifPresent(next -> {
                next.setDefaultAddress(true);
                addresses.save(next);
            });
        }
    }

    @Override
    @Transactional
    public AddressDto setDefault(long userId, long addressId) {
        find(userId, addressId);
        addresses.clearDefaultForUser(userId);
        Address address = find(userId, addressId);
        address.setDefaultAddress(true);
        return AddressMapper.toDto(addresses.save(address));
    }

    private Address find(long userId, long addressId) {
        return addresses.findByIdAndUserId(addressId, userId)
                .orElseThrow(() -> new NotFoundException("Address not found"));
    }

    private static void apply(Address a, AddressRequest r) {
        a.setFullName(r.fullName().trim());
        a.setPhone(IndianPhoneValidator.normalize(r.phone()));
        a.setLine1(r.line1().trim());
        a.setLine2(blankToNull(r.line2()));
        a.setLandmark(blankToNull(r.landmark()));
        a.setCity(r.city().trim());
        a.setState(r.state().trim());
        a.setPincode(r.pincode().trim());
        if (r.type() != null) {
            a.setType(r.type());
        }
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
