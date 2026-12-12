package com.maandhaga.adminops;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

import com.fasterxml.jackson.databind.JsonNode;
import com.maandhaga.entity.Address;
import com.maandhaga.entity.Order;
import com.maandhaga.entity.Product;
import com.maandhaga.entity.ProductVariant;
import com.maandhaga.entity.RefreshToken;
import com.maandhaga.entity.User;
import com.maandhaga.entity.enums.AddressType;
import com.maandhaga.entity.enums.OrderStatus;
import com.maandhaga.entity.enums.UserStatus;
import com.maandhaga.repository.AddressRepository;
import com.maandhaga.repository.RefreshTokenRepository;
import com.maandhaga.support.TestAuth;

class AdminOpsCustomerTest extends AbstractAdminOpsTest {

    @Autowired AddressRepository addressRepository;
    @Autowired RefreshTokenRepository refreshTokenRepository;

    private User named(TestAuth.TestUser t, String name, String phone) {
        User u = user(t);
        u.setName(name);
        u.setPhone(phone);
        return userRepository.saveAndFlush(u);
    }

    private JsonNode list(String... params) throws Exception {
        var req = asAdmin(get("/api/v1/admin/customers"));
        for (int i = 0; i < params.length; i += 2) {
            req.param(params[i], params[i + 1]);
        }
        return data(mvc.perform(req).andExpect(status().isOk()).andReturn());
    }

    private static List<Long> ids(JsonNode page) {
        List<Long> ids = new ArrayList<>();
        page.get("items").forEach(n -> ids.add(n.get("id").asLong()));
        return ids;
    }

    private RefreshToken token(User u) {
        RefreshToken t = new RefreshToken();
        t.setUser(u);
        t.setTokenHash(random() + random() + random() + random());
        t.setFamilyId(random());
        t.setExpiresAt(Instant.now().plus(7, ChronoUnit.DAYS));
        return refreshTokenRepository.saveAndFlush(t);
    }

    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder setStatus(long id, String status)
            throws Exception {
        return json(patch("/api/v1/admin/customers/" + id + "/status"), Map.of("status", status));
    }

    @Test
    void listSearchesNameEmailPhoneAndFiltersStatusWithAggregates() throws Exception {
        String tag = random();
        TestAuth.TestUser a = testAuth.newCustomer();
        TestAuth.TestUser b = testAuth.newCustomer();
        TestAuth.TestUser c = testAuth.newCustomer();
        named(a, "Zed " + tag + " Alpha", "9000000001");
        named(b, "Bee Beta", "9" + tag.replaceAll("[^0-9]", "7").substring(0, 4) + "55555");
        named(c, "Cee Gamma " + tag, "9000000003");
        User cu = user(c);
        cu.setStatus(UserStatus.BLOCKED);
        userRepository.saveAndFlush(cu);

        Order o1 = newOrder(user(a), OrderStatus.DELIVERED, "400.00", Instant.now().minus(2, ChronoUnit.DAYS));
        newOrder(user(a), OrderStatus.PLACED, "100.50", Instant.now().minus(1, ChronoUnit.DAYS));
        newOrder(user(a), OrderStatus.CANCELLED, "9000.00", Instant.now());

        // name search is case-insensitive; staff never show up
        JsonNode byName = list("q", tag.toUpperCase());
        assertThat(ids(byName)).contains(a.id(), c.id()).doesNotContain(b.id(), admin.id());
        // e-mail search
        assertThat(ids(list("q", b.email().toUpperCase()))).containsExactly(b.id());
        // phone search
        assertThat(ids(list("q", "9000000003"))).contains(c.id()).doesNotContain(a.id());
        // status filter
        JsonNode blocked = list("q", tag, "status", "BLOCKED");
        assertThat(ids(blocked)).containsExactly(c.id());
        assertThat(ids(list("q", tag, "status", "ACTIVE"))).containsExactly(a.id());
        // wildcard characters in the search term are literal
        assertThat(ids(list("q", "%"))).doesNotContain(a.id());

        JsonNode row = null;
        for (JsonNode n : list("q", tag, "status", "ACTIVE").get("items")) {
            row = n;
        }
        assertThat(row.get("orderCount").asLong()).isEqualTo(3);
        assertThat(money(row.get("lifetimeValue"))).isEqualByComparingTo("500.50"); // DELIVERED + PLACED only
        assertThat(row.get("lastOrderAt").asText()).isNotEmpty();
        assertThat(row.get("name").asText()).contains("Alpha");
        assertThat(o1.getId()).isNotNull();
    }

    @Test
    void listPagesAndSortsAndRejectsUnknownSortField() throws Exception {
        String tag = random();
        for (String n : new String[] {"Charlie", "Alice", "Bob"}) {
            named(testAuth.newCustomer(), n + " " + tag, null);
        }
        JsonNode asc = list("q", tag, "sort", "name,asc");
        assertThat(asc.get("items").get(0).get("name").asText()).startsWith("Alice");
        assertThat(asc.get("items").get(2).get("name").asText()).startsWith("Charlie");
        JsonNode desc = list("q", tag, "sort", "name,desc");
        assertThat(desc.get("items").get(0).get("name").asText()).startsWith("Charlie");

        JsonNode page = list("q", tag, "sort", "name", "size", "2", "page", "1");
        assertThat(page.get("items")).hasSize(1);
        assertThat(page.get("totalItems").asLong()).isEqualTo(3);
        assertThat(page.get("totalPages").asInt()).isEqualTo(2);
        assertThat(page.get("page").asInt()).isEqualTo(1);

        mvc.perform(asAdmin(get("/api/v1/admin/customers")).param("sort", "passwordHash,asc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_SORT"));
        mvc.perform(asAdmin(get("/api/v1/admin/customers")).param("status", "FOO"))
                .andExpect(status().isBadRequest());
        // lastLoginAt sorting works with null values
        list("sort", "lastLoginAt,desc");
    }

    @Test
    void detailShowsProfileAddressesOrderCountLifetimeValueAndLastOrder() throws Exception {
        TestAuth.TestUser t = testAuth.newCustomer();
        User u = user(t);
        Address home = new Address();
        home.setUser(u);
        home.setFullName("Home Name");
        home.setPhone("9876543210");
        home.setLine1("1 Rose Lane");
        home.setCity("Chennai");
        home.setState("Tamil Nadu");
        home.setPincode("600001");
        home.setType(AddressType.HOME);
        home.setDefaultAddress(true);
        addressRepository.saveAndFlush(home);

        newOrder(u, OrderStatus.DELIVERED, "1000.00", Instant.now().minus(5, ChronoUnit.DAYS));
        newOrder(u, OrderStatus.REFUNDED, "300.00", Instant.now().minus(4, ChronoUnit.DAYS));
        Product p = newProduct("Detail");
        ProductVariant v = newVariant(p, "M", "Red", 5, null);
        Order last = newOrder(u, OrderStatus.PLACED, "250.00", Instant.now().minus(1, ChronoUnit.HOURS));
        newLine(last, v, 2, "250.00");

        JsonNode d = data(mvc.perform(asAdmin(get("/api/v1/admin/customers/" + t.id())))
                .andExpect(status().isOk()).andReturn());
        assertThat(d.get("email").asText()).isEqualTo(t.email());
        assertThat(d.get("status").asText()).isEqualTo("ACTIVE");
        assertThat(d.has("passwordHash")).isFalse();
        assertThat(d.get("addresses")).hasSize(1);
        assertThat(d.get("addresses").get(0).get("line1").asText()).isEqualTo("1 Rose Lane");
        assertThat(d.get("addresses").get(0).get("isDefault").asBoolean()).isTrue();
        assertThat(d.get("orderCount").asLong()).isEqualTo(3);
        assertThat(money(d.get("lifetimeValue"))).isEqualByComparingTo("1250.00");
        assertThat(d.get("lastOrder").get("orderNumber").asText()).isEqualTo(last.getOrderNumber());
        assertThat(d.get("lastOrder").get("itemCount").asLong()).isEqualTo(2);
        assertThat(d.get("lastOrderAt").asText()).isNotEmpty();
    }

    @Test
    void detailOfCustomerWithoutOrdersHasZeros() throws Exception {
        TestAuth.TestUser t = testAuth.newCustomer();
        mvc.perform(asAdmin(get("/api/v1/admin/customers/" + t.id())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.orderCount").value(0))
                .andExpect(jsonPath("$.data.lifetimeValue").value(0.0))
                .andExpect(jsonPath("$.data.lastOrder").doesNotExist())
                .andExpect(jsonPath("$.data.addresses.length()").value(0));
    }

    @Test
    void staffAndUnknownIdsAreNotFoundOnTheReadEndpoints() throws Exception {
        TestAuth.TestUser staff = testAuth.newAdmin();
        TestAuth.TestUser superAdmin = testAuth.newSuperAdmin();
        for (long id : new long[] {staff.id(), superAdmin.id(), 987_654_321L}) {
            mvc.perform(asAdmin(get("/api/v1/admin/customers/" + id)))
                    .andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.error.code").value("CUSTOMER_NOT_FOUND"));
            mvc.perform(asAdmin(get("/api/v1/admin/customers/" + id + "/orders")))
                    .andExpect(status().isNotFound());
        }
    }

    @Test
    void customerOrdersArePagedNewestFirstAndFilterable() throws Exception {
        TestAuth.TestUser t = testAuth.newCustomer();
        User u = user(t);
        TestAuth.TestUser other = testAuth.newCustomer();
        newOrder(user(other), OrderStatus.PLACED, "5.00", Instant.now());
        Order oldest = newOrder(u, OrderStatus.DELIVERED, "10.00", Instant.now().minus(3, ChronoUnit.DAYS));
        Order middle = newOrder(u, OrderStatus.CANCELLED, "20.00", Instant.now().minus(2, ChronoUnit.DAYS));
        Order newest = newOrder(u, OrderStatus.PLACED, "30.00", Instant.now().minus(1, ChronoUnit.DAYS));
        Product p = newProduct("Orders");
        ProductVariant v = newVariant(p, "M", "Red", 5, null);
        newLine(newest, v, 3, "30.00");

        JsonNode all = data(mvc.perform(asAdmin(get("/api/v1/admin/customers/" + t.id() + "/orders")))
                .andExpect(status().isOk()).andReturn());
        assertThat(all.get("totalItems").asLong()).isEqualTo(3);
        assertThat(all.get("items").get(0).get("orderNumber").asText()).isEqualTo(newest.getOrderNumber());
        assertThat(all.get("items").get(0).get("itemCount").asLong()).isEqualTo(3);
        assertThat(all.get("items").get(2).get("orderNumber").asText()).isEqualTo(oldest.getOrderNumber());

        JsonNode paged = data(mvc.perform(asAdmin(get("/api/v1/admin/customers/" + t.id() + "/orders"))
                .param("size", "1").param("page", "1")).andExpect(status().isOk()).andReturn());
        assertThat(paged.get("items")).hasSize(1);
        assertThat(paged.get("items").get(0).get("orderNumber").asText()).isEqualTo(middle.getOrderNumber());
        assertThat(paged.get("totalPages").asInt()).isEqualTo(3);

        JsonNode cancelled = data(mvc.perform(asAdmin(get("/api/v1/admin/customers/" + t.id() + "/orders"))
                .param("status", "CANCELLED")).andExpect(status().isOk()).andReturn());
        assertThat(cancelled.get("totalItems").asLong()).isEqualTo(1);
    }

    @Test
    void blockingRevokesRefreshTokensRejectsTheOldAccessTokenAndBlocksLogin() throws Exception {
        TestAuth.TestUser t = testAuth.newCustomer();
        User u = user(t);
        token(u);
        token(u);
        assertThat(refreshTokenRepository.countByUserIdAndRevokedAtIsNull(t.id())).isEqualTo(2);
        mvc.perform(asToken(get("/api/v1/me"), t.token())).andExpect(status().isOk());

        mvc.perform(setStatus(t.id(), "BLOCKED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("BLOCKED"))
                .andExpect(jsonPath("$.data.id").value(t.id()));

        assertThat(userRepository.findById(t.id()).orElseThrow().getStatus()).isEqualTo(UserStatus.BLOCKED);
        assertThat(refreshTokenRepository.countByUserIdAndRevokedAtIsNull(t.id())).isZero();
        mvc.perform(asToken(get("/api/v1/me"), t.token())).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("email", t.email(), "password", t.password()))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("ACCOUNT_BLOCKED"));

        // blocking again is idempotent
        mvc.perform(setStatus(t.id(), "BLOCKED")).andExpect(status().isOk());

        // unblocking restores access (a new sign-in), but never the revoked tokens
        mvc.perform(setStatus(t.id(), "ACTIVE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("ACTIVE"));
        mvc.perform(asToken(get("/api/v1/me"), t.token())).andExpect(status().isOk());
        assertThat(refreshTokenRepository.countByUserIdAndRevokedAtIsNull(t.id())).isZero();
    }

    @Test
    void blockingOneCustomerLeavesOthersTokensAlone() throws Exception {
        TestAuth.TestUser blockedOne = testAuth.newCustomer();
        TestAuth.TestUser other = testAuth.newCustomer();
        token(user(blockedOne));
        token(user(other));
        mvc.perform(setStatus(blockedOne.id(), "BLOCKED")).andExpect(status().isOk());
        assertThat(refreshTokenRepository.countByUserIdAndRevokedAtIsNull(other.id())).isEqualTo(1);
    }

    @Test
    void adminCannotBlockThemselvesASuperAdminOrAnotherStaffAccountAndRulesAreCoded() throws Exception {
        // yourself (an admin is not even a customer: the self check comes first)
        mvc.perform(setStatus(admin.id(), "BLOCKED"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("CANNOT_MODIFY_OWN_ACCOUNT"));

        TestAuth.TestUser superAdmin = testAuth.newSuperAdmin();
        mvc.perform(setStatus(superAdmin.id(), "BLOCKED"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("CANNOT_MODIFY_SUPER_ADMIN"));
        assertThat(userRepository.findById(superAdmin.id()).orElseThrow().getStatus()).isEqualTo(UserStatus.ACTIVE);

        TestAuth.TestUser otherAdmin = testAuth.newAdmin();
        mvc.perform(setStatus(otherAdmin.id(), "BLOCKED"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("NOT_A_CUSTOMER"));
        assertThat(userRepository.findById(otherAdmin.id()).orElseThrow().getStatus()).isEqualTo(UserStatus.ACTIVE);

        mvc.perform(setStatus(987_654_321L, "BLOCKED"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("CUSTOMER_NOT_FOUND"));
    }

    @Test
    void superAdminCannotBlockThemselvesEither() throws Exception {
        TestAuth.TestUser superAdmin = testAuth.newSuperAdmin();
        mvc.perform(patch("/api/v1/admin/customers/" + superAdmin.id() + "/status")
                .header("Authorization", superAdmin.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"status\":\"BLOCKED\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("CANNOT_MODIFY_OWN_ACCOUNT"));
    }

    @Test
    void statusRequestIsValidated() throws Exception {
        TestAuth.TestUser t = testAuth.newCustomer();
        mvc.perform(asAdmin(patch("/api/v1/admin/customers/" + t.id() + "/status"))
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"));
        mvc.perform(asAdmin(patch("/api/v1/admin/customers/" + t.id() + "/status"))
                .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"DELETED\"}"))
                .andExpect(status().isBadRequest());
    }
}
