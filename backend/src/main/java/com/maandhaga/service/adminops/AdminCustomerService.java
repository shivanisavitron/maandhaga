package com.maandhaga.service.adminops;

import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.maandhaga.dto.response.PageResponse;
import com.maandhaga.dto.response.adminops.AdminCustomerDetailDto;
import com.maandhaga.dto.response.adminops.AdminCustomerListItemDto;
import com.maandhaga.dto.response.adminops.AdminCustomerOrderDto;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.RoleName;
import com.maandhaga.entity.enums.UserStatus;
import com.maandhaga.exception.BadRequestException;
import com.maandhaga.exception.BusinessRuleException;
import com.maandhaga.exception.NotFoundException;
import com.maandhaga.mapper.AddressMapper;
import com.maandhaga.repository.AddressRepository;
import com.maandhaga.repository.AdminOpsStatsRepository;
import com.maandhaga.repository.AdminOpsStatsRepository.CustomerAggregate;
import com.maandhaga.repository.RefreshTokenRepository;
import com.maandhaga.repository.UserRepository;
import com.maandhaga.util.MoneyUtil;

/**
 * Customer management for admins. Only CUSTOMER accounts are managed here (see {@link CustomerSpecifications}); staff
 * accounts are invisible on the read endpoints (404) and refused on the status endpoint.
 */
@Service
public class AdminCustomerService {

    /** Sortable fields of the list (anything else is a 400). */
    static final Set<String> SORT_FIELDS = Set.of("createdAt", "name", "email", "lastLoginAt");

    private final UserRepository users;
    private final AddressRepository addresses;
    private final RefreshTokenRepository refreshTokens;
    private final AdminOpsStatsRepository stats;

    public AdminCustomerService(UserRepository users, AddressRepository addresses,
            RefreshTokenRepository refreshTokens, AdminOpsStatsRepository stats) {
        this.users = users;
        this.addresses = addresses;
        this.refreshTokens = refreshTokens;
        this.stats = stats;
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminCustomerListItemDto> list(String q, UserStatus status, String sort, int page, int size) {
        PageRequest pageable = PageRequest.of(Math.max(page, 0), clampSize(size), parseSort(sort));
        Page<User> result = users.findAll(CustomerSpecifications.customers(
                CustomerSpecifications.containsPattern(q, true), CustomerSpecifications.containsPattern(q, false),
                status), pageable);
        Map<Long, CustomerAggregate> agg = aggregates(result.getContent().stream().map(User::getId).toList());
        return PageResponse.of(result, u -> toListItem(u, agg.get(u.getId())));
    }

    @Transactional(readOnly = true)
    public AdminCustomerDetailDto get(long id) {
        User user = loadCustomer(id);
        return detail(user);
    }

    @Transactional(readOnly = true)
    public PageResponse<AdminCustomerOrderDto> orders(long id, OrderStatus status, int page, int size) {
        loadCustomer(id);
        PageRequest pageable = PageRequest.of(Math.max(page, 0), clampSize(size),
                Sort.by(Sort.Order.desc("placedAt"), Sort.Order.desc("id")));
        Page<Order> result = status == null ? stats.findByUserId(id, pageable)
                : stats.findByUserIdAndStatus(id, status, pageable);
        Map<Long, Long> items = itemCounts(result.getContent());
        return PageResponse.of(result, o -> toOrderDto(o, items.getOrDefault(o.getId(), 0L)));
    }

    /**
     * Blocks or unblocks a customer. Blocking also revokes every active refresh token of the user (access tokens
     * stop working at once because the JWT filter rejects blocked users). Unblocking does not restore revoked tokens:
     * the customer signs in again.
     */
    @Transactional
    public AdminCustomerDetailDto setStatus(long actorId, long id, UserStatus status) {
        if (actorId == id) {
            throw new BusinessRuleException("CANNOT_MODIFY_OWN_ACCOUNT", "You cannot change your own account status");
        }
        User user = users.findWithRolesById(id)
                .orElseThrow(() -> new NotFoundException("CUSTOMER_NOT_FOUND", "Customer not found"));
        Set<RoleName> roles = user.getRoles().stream().map(r -> r.getName()).collect(Collectors.toSet());
        if (roles.contains(RoleName.SUPER_ADMIN)) {
            throw new BusinessRuleException("CANNOT_MODIFY_SUPER_ADMIN", "A super admin account cannot be blocked here");
        }
        if (!isCustomer(roles)) {
            throw new BusinessRuleException("NOT_A_CUSTOMER", "Only customer accounts can be managed here");
        }
        if (user.getStatus() != status) {
            user.setStatus(status);
            users.saveAndFlush(user);
        }
        if (status == UserStatus.BLOCKED) {
            // clears the persistence context: everything below re-reads
            refreshTokens.revokeAllForUser(id, Instant.now());
        }
        return detail(loadCustomer(id));
    }

    private User loadCustomer(long id) {
        User user = users.findWithRolesById(id)
                .orElseThrow(() -> new NotFoundException("CUSTOMER_NOT_FOUND", "Customer not found"));
        Set<RoleName> roles = user.getRoles().stream().map(r -> r.getName()).collect(Collectors.toSet());
        if (!isCustomer(roles)) {
            throw new NotFoundException("CUSTOMER_NOT_FOUND", "Customer not found");
        }
        return user;
    }

    private static boolean isCustomer(Set<RoleName> roles) {
        return roles.contains(RoleName.CUSTOMER) && !roles.contains(RoleName.ADMIN)
                && !roles.contains(RoleName.SUPER_ADMIN);
    }

    private AdminCustomerDetailDto detail(User user) {
        CustomerAggregate agg = aggregates(List.of(user.getId())).get(user.getId());
        AdminCustomerOrderDto last = stats.findFirstByUserIdOrderByPlacedAtDescIdDesc(user.getId())
                .map(o -> toOrderDto(o, itemCounts(List.of(o)).getOrDefault(o.getId(), 0L))).orElse(null);
        return new AdminCustomerDetailDto(user.getId(), user.getName(), user.getEmail(), user.getPhone(),
                user.getStatus(), user.isEmailVerified(), user.getLastLoginAt(), user.getCreatedAt(),
                addresses.findByUserIdOrderByDefaultAddressDescIdDesc(user.getId()).stream()
                        .map(AddressMapper::toDto).toList(),
                agg == null || agg.getOrderCount() == null ? 0 : agg.getOrderCount(),
                agg == null ? MoneyUtil.ZERO : MoneyUtil.of(agg.getLifetimeValue()),
                agg == null ? null : agg.getLastOrderAt(), last);
    }

    private Map<Long, CustomerAggregate> aggregates(Collection<Long> userIds) {
        Map<Long, CustomerAggregate> map = new HashMap<>();
        if (userIds.isEmpty()) {
            return map;
        }
        stats.customerAggregates(userIds, DashboardService.REVENUE_STATUSES)
                .forEach(a -> map.put(a.getUserId(), a));
        return map;
    }

    private Map<Long, Long> itemCounts(List<Order> orders) {
        Map<Long, Long> map = new HashMap<>();
        if (orders.isEmpty()) {
            return map;
        }
        stats.itemCounts(orders.stream().map(Order::getId).toList())
                .forEach(r -> map.put(r.getOrderId(), r.getUnits() == null ? 0L : r.getUnits()));
        return map;
    }

    private static AdminCustomerListItemDto toListItem(User u, CustomerAggregate a) {
        return new AdminCustomerListItemDto(u.getId(), u.getName(), u.getEmail(), u.getPhone(), u.getStatus(),
                u.isEmailVerified(), u.getLastLoginAt(), u.getCreatedAt(),
                a == null || a.getOrderCount() == null ? 0 : a.getOrderCount(),
                a == null ? MoneyUtil.ZERO : MoneyUtil.of(a.getLifetimeValue()),
                a == null ? null : a.getLastOrderAt());
    }

    private static AdminCustomerOrderDto toOrderDto(Order o, long itemCount) {
        return new AdminCustomerOrderDto(o.getId(), o.getOrderNumber(), o.getStatus(), o.getPaymentMethod(),
                o.getPaymentStatus(), MoneyUtil.of(o.getTotalAmount()), itemCount, o.getPlacedAt(),
                o.getDeliveredAt());
    }

    static int clampSize(int size) {
        return size <= 0 ? 20 : Math.min(size, 100);
    }

    /** "field" or "field,asc|desc"; default createdAt,desc; a stable id tie-breaker is always appended. */
    static Sort parseSort(String sort) {
        String field = "createdAt";
        Sort.Direction dir = Sort.Direction.DESC;
        if (sort != null && !sort.isBlank()) {
            String[] parts = sort.split(",", 2);
            field = parts[0].trim();
            if (!SORT_FIELDS.contains(field)) {
                throw new BadRequestException("INVALID_SORT", "sort must be one of " + SORT_FIELDS);
            }
            dir = Sort.Direction.ASC;
            if (parts.length > 1) {
                String d = parts[1].trim();
                if (d.equalsIgnoreCase("desc")) {
                    dir = Sort.Direction.DESC;
                } else if (!d.equalsIgnoreCase("asc")) {
                    throw new BadRequestException("INVALID_SORT", "sort direction must be asc or desc");
                }
            }
        }
        // NULL precedence cannot be set through Criteria sorting: PostgreSQL puts NULLs last for asc, first for desc
        return Sort.by(new Sort.Order(dir, field), new Sort.Order(dir, "id"));
    }
}
