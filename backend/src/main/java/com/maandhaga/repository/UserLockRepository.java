package com.maandhaga.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.User;

import jakarta.persistence.LockModeType;

/**
 * Row lock on a user, used by the cart and wishlist services to serialize the mutations of one user's cart
 * (find-or-create of the cart row, quantity merges) without relying on catching unique-constraint violations.
 */
public interface UserLockRepository extends Repository<User, Long> {

    /** {@code SELECT ... FOR UPDATE}; requires an active transaction. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.id = :id")
    Optional<User> lockById(@Param("id") Long id);
}
