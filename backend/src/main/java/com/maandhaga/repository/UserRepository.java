package com.maandhaga.repository;

import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.RoleName;
import com.maandhaga.entity.enums.UserStatus;

public interface UserRepository extends JpaRepository<User, Long>, JpaSpecificationExecutor<User> {

    Optional<User> findByEmailIgnoreCase(String email);

    /** Loads the roles eagerly (use for authentication / token issuing). */
    @EntityGraph(attributePaths = "roles")
    Optional<User> findWithRolesByEmailIgnoreCase(String email);

    @EntityGraph(attributePaths = "roles")
    Optional<User> findWithRolesById(Long id);

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByRoles_Name(RoleName name);

    long countByRoles_Name(RoleName name);

    /**
     * Admin search. {@code pattern} is a pre-built lower-case LIKE pattern (e.g. {@code %asha%}) or null;
     * {@code status} and {@code role} are optional filters.
     */
    @Query(value = "select distinct u from User u left join u.roles r where "
            + "(:status is null or u.status = :status) and (:role is null or r.name = :role) and "
            + "(:pattern is null or lower(u.name) like :pattern or lower(u.email) like :pattern or u.phone like :pattern)",
            countQuery = "select count(distinct u) from User u left join u.roles r where "
            + "(:status is null or u.status = :status) and (:role is null or r.name = :role) and "
            + "(:pattern is null or lower(u.name) like :pattern or lower(u.email) like :pattern or u.phone like :pattern)")
    Page<User> search(@Param("pattern") String pattern, @Param("status") UserStatus status,
            @Param("role") RoleName role, Pageable pageable);
}
