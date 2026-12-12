package com.maandhaga.cms;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.maandhaga.service.cms.SiteConfigService;
import com.maandhaga.support.AbstractIntegrationTest;
import com.maandhaga.support.TestAuth;

/**
 * Shared fixtures for the CMS API tests: a SUPER_ADMIN (real JWT), JSON helpers, and a cleared site-config cache
 * (other test classes in the shared context may have warmed it). Tests are transactional and roll back.
 */
@Transactional
abstract class AbstractCmsApiTest extends AbstractIntegrationTest {

    @Autowired protected MockMvc mvc;
    @Autowired protected ObjectMapper objectMapper;
    @Autowired protected TestAuth testAuth;
    @Autowired protected SiteConfigService siteConfig;

    protected TestAuth.TestUser superAdmin;

    @BeforeEach
    void setUpCms() {
        siteConfig.evict();
        superAdmin = testAuth.newSuperAdmin();
    }

    protected static String random() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 8);
    }

    protected MockHttpServletRequestBuilder asSuper(MockHttpServletRequestBuilder b) {
        return b.header("Authorization", superAdmin.bearer());
    }

    protected MockHttpServletRequestBuilder asToken(MockHttpServletRequestBuilder b, String token) {
        return b.header("Authorization", TestAuth.bearer(token));
    }

    protected MockHttpServletRequestBuilder superJson(MockHttpServletRequestBuilder b, Object body) throws Exception {
        return asSuper(b).contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body));
    }

    protected JsonNode body(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }

    protected JsonNode data(MvcResult result) throws Exception {
        return body(result).get("data");
    }

    /** Insertion-ordered map builder: {@code map("a", 1, "b", 2)}. */
    protected static Map<String, Object> map(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) {
            m.put((String) kv[i], kv[i + 1]);
        }
        return m;
    }
}
