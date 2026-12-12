package com.maandhaga.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.Address;

public interface AddressRepository extends JpaRepository<Address, Long> {

    /** Default address first, then newest. */
    List<Address> findByUserIdOrderByDefaultAddressDescIdDesc(Long userId);

    /** Ownership-safe lookup: returns empty for another user's address. */
    Optional<Address> findByIdAndUserId(Long id, Long userId);

    Optional<Address> findFirstByUserIdAndDefaultAddressTrue(Long userId);

    long countByUserId(Long userId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update Address a set a.defaultAddress = false where a.user.id = :userId and a.defaultAddress = true")
    int clearDefaultForUser(@Param("userId") Long userId);
}
