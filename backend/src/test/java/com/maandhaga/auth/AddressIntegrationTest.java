package com.maandhaga.auth;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.LinkedHashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.maandhaga.support.AbstractIntegrationTest;
import com.maandhaga.support.TestAuth;

class AddressIntegrationTest extends AbstractIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired TestAuth testAuth;

    private static Map<String, Object> address(String line1, Boolean isDefault) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("fullName", "Asha Verma");
        m.put("phone", "9876543210");
        m.put("line1", line1);
        m.put("line2", "Near Park");
        m.put("landmark", "Opposite school");
        m.put("city", "Jaipur");
        m.put("state", "Rajasthan");
        m.put("pincode", "302001");
        m.put("type", "WORK");
        if (isDefault != null) {
            m.put("isDefault", isDefault);
        }
        return m;
    }

    private long create(String auth, String line1, Boolean isDefault) throws Exception {
        String body = mvc.perform(post("/api/v1/me/addresses").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(address(line1, isDefault))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(body).path("data").path("id").asLong();
    }

    @Test
    void crudAndDefaultHandling() throws Exception {
        String auth = testAuth.newCustomer().bearer();

        mvc.perform(get("/api/v1/me/addresses").header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(0)));

        // first address becomes the default automatically
        mvc.perform(post("/api/v1/me/addresses").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(address("12 MG Road", null))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.isDefault").value(true))
                .andExpect(jsonPath("$.data.type").value("WORK"))
                .andExpect(jsonPath("$.data.pincode").value("302001"));
        long first = json.readTree(mvc.perform(get("/api/v1/me/addresses").header("Authorization", auth))
                .andReturn().getResponse().getContentAsString()).path("data").get(0).path("id").asLong();

        // second one is not default unless asked
        long second = create(auth, "7 Lake View", null);
        mvc.perform(get("/api/v1/me/addresses").header("Authorization", auth))
                .andExpect(jsonPath("$.data", hasSize(2)))
                .andExpect(jsonPath("$.data[0].id").value(first))
                .andExpect(jsonPath("$.data[0].isDefault").value(true))
                .andExpect(jsonPath("$.data[1].isDefault").value(false));

        // third one asks to be the default: it takes over
        long third = create(auth, "99 Hill Street", true);
        mvc.perform(get("/api/v1/me/addresses").header("Authorization", auth))
                .andExpect(jsonPath("$.data", hasSize(3)))
                .andExpect(jsonPath("$.data[0].id").value(third))
                .andExpect(jsonPath("$.data[*].isDefault", hasItem(false)));

        // PATCH default
        mvc.perform(patch("/api/v1/me/addresses/" + second + "/default").header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(second))
                .andExpect(jsonPath("$.data.isDefault").value(true));
        mvc.perform(get("/api/v1/me/addresses").header("Authorization", auth))
                .andExpect(jsonPath("$.data[0].id").value(second))
                .andExpect(jsonPath("$.data[1].isDefault").value(false))
                .andExpect(jsonPath("$.data[2].isDefault").value(false));

        // update fields (and keep default as it is)
        Map<String, Object> changed = address("7 Lake View Apartments", null);
        changed.put("city", "Udaipur");
        changed.put("phone", "+91 9123456789");
        mvc.perform(put("/api/v1/me/addresses/" + second).header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(changed)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.line1").value("7 Lake View Apartments"))
                .andExpect(jsonPath("$.data.city").value("Udaipur"))
                .andExpect(jsonPath("$.data.phone").value("9123456789"))
                .andExpect(jsonPath("$.data.isDefault").value(true));

        // update with isDefault=true moves the default
        mvc.perform(put("/api/v1/me/addresses/" + first).header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(address("12 MG Road", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.isDefault").value(true));
        mvc.perform(get("/api/v1/me/addresses").header("Authorization", auth))
                .andExpect(jsonPath("$.data[0].id").value(first))
                .andExpect(jsonPath("$.data[1].isDefault").value(false))
                .andExpect(jsonPath("$.data[2].isDefault").value(false));

        // deleting the default promotes the newest remaining address
        mvc.perform(delete("/api/v1/me/addresses/" + first).header("Authorization", auth))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/me/addresses").header("Authorization", auth))
                .andExpect(jsonPath("$.data", hasSize(2)))
                .andExpect(jsonPath("$.data[0].id").value(third))
                .andExpect(jsonPath("$.data[0].isDefault").value(true))
                .andExpect(jsonPath("$.data[1].isDefault").value(false));

        // deleting a non-default one leaves the default alone
        mvc.perform(delete("/api/v1/me/addresses/" + second).header("Authorization", auth)).andExpect(status().isOk());
        mvc.perform(get("/api/v1/me/addresses").header("Authorization", auth))
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].isDefault").value(true));
    }

    @Test
    void anotherUsersAddressLooksNonExistent() throws Exception {
        String alice = testAuth.newCustomer().bearer();
        String bob = testAuth.newCustomer().bearer();
        long aliceAddress = create(alice, "Alice Street 1", null);

        mvc.perform(get("/api/v1/me/addresses").header("Authorization", bob))
                .andExpect(jsonPath("$.data", hasSize(0)));
        mvc.perform(put("/api/v1/me/addresses/" + aliceAddress).header("Authorization", bob)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(address("Hijacked", true))))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("NOT_FOUND"));
        mvc.perform(patch("/api/v1/me/addresses/" + aliceAddress + "/default").header("Authorization", bob))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/api/v1/me/addresses/" + aliceAddress).header("Authorization", bob))
                .andExpect(status().isNotFound());

        // and Alice's address is untouched
        mvc.perform(get("/api/v1/me/addresses").header("Authorization", alice))
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].line1").value("Alice Street 1"));

        // unknown id is the same 404
        mvc.perform(delete("/api/v1/me/addresses/999999999").header("Authorization", alice))
                .andExpect(status().isNotFound());
    }

    @Test
    void validationErrorsAndAuthentication() throws Exception {
        String auth = testAuth.newCustomer().bearer();
        Map<String, Object> bad = address("", null);
        bad.put("phone", "12345");
        bad.put("pincode", "00");
        bad.put("city", " ");
        mvc.perform(post("/api/v1/me/addresses").header("Authorization", auth)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(bad)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.error.fieldErrors[*].field", hasItem("line1")))
                .andExpect(jsonPath("$.error.fieldErrors[*].field", hasItem("phone")))
                .andExpect(jsonPath("$.error.fieldErrors[*].field", hasItem("pincode")))
                .andExpect(jsonPath("$.error.fieldErrors[*].field", hasItem("city")));

        mvc.perform(get("/api/v1/me/addresses")).andExpect(status().isUnauthorized());
    }
}
