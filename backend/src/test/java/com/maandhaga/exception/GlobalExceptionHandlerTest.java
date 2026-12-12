package com.maandhaga.exception;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import java.util.Set;

import jakarta.validation.ConstraintViolationException;
import jakarta.validation.Valid;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.validation.beanvalidation.LocalValidatorFactoryBean;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseBody;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.maandhaga.dto.response.ApiResponse;
import com.maandhaga.security.UserPrincipal;
import com.maandhaga.validation.IndianPhone;

class GlobalExceptionHandlerTest {

    record Body(@NotBlank(message = "Name is required") String name,
            @Min(value = 1, message = "Quantity must be at least 1") int qty,
            @IndianPhone String phone) {
    }

    /**
     * Test-only controller. Standalone MockMvc needs a controller stereotype; the never-active profile keeps
     * component scanning in other (Spring Boot) tests from ever registering it.
     */
    @Controller
    @Profile("handler-test-only-never-active")
    @RequestMapping("/t")
    @ResponseBody
    static class TestController {
        @GetMapping("/ok")
        ApiResponse<Map<String, String>> ok() {
            return ApiResponse.ok(Map.of("hello", "world"));
        }

        @PostMapping("/validate")
        ApiResponse<Void> validate(@Valid @RequestBody Body body) {
            return ApiResponse.ok();
        }

        @GetMapping("/notfound")
        void notFound() {
            throw new NotFoundException("Product not found");
        }

        @GetMapping("/bad")
        void bad() {
            throw new BadRequestException("Nope");
        }

        @GetMapping("/conflict")
        void conflict() {
            throw new ConflictException("EMAIL_TAKEN", "Email already registered");
        }

        @GetMapping("/forbidden")
        void forbidden() {
            throw new ForbiddenException("Not yours");
        }

        @GetMapping("/unauthorized")
        void unauthorized() {
            throw new UnauthorizedException("INVALID_CREDENTIALS", "Invalid email or password");
        }

        @GetMapping("/rule")
        void rule() {
            throw new BusinessRuleException("OUT_OF_STOCK", "Only 2 left");
        }

        @GetMapping("/denied")
        void denied() {
            throw new AccessDeniedException("method security says no: ROLE_ADMIN");
        }

        @GetMapping("/optimistic")
        void optimistic() {
            throw new ObjectOptimisticLockingFailureException("Product", 7L);
        }

        @GetMapping("/integrity")
        void integrity() {
            throw new DataIntegrityViolationException(
                    "could not execute statement; Duplicate entry 'a@b.c' for key 'users.uk_email'");
        }

        @GetMapping("/boom")
        void boom() {
            throw new IllegalStateException("jdbc:postgresql://secret-host password=hunter2");
        }

        @GetMapping("/constraint")
        void constraint() {
            Validator v = Validation.buildDefaultValidatorFactory().getValidator();
            throw new ConstraintViolationException(Set.copyOf(v.validate(new Body("", 0, null))));
        }

        @GetMapping("/typed/{id}")
        void typed(@PathVariable Long id) {
        }

        @GetMapping("/param")
        void param(@RequestParam String q) {
        }
    }

    private MockMvc mvc;

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @BeforeEach
    void setUp() {
        LocalValidatorFactoryBean validator = new LocalValidatorFactoryBean();
        validator.afterPropertiesSet();
        // same global setting as application.yml (spring.jackson.default-property-inclusion=non_null)
        ObjectMapper mapper = new ObjectMapper().findAndRegisterModules()
                .setSerializationInclusion(JsonInclude.Include.NON_NULL);
        mvc = MockMvcBuilders.standaloneSetup(new TestController())
                .setControllerAdvice(new GlobalExceptionHandler())
                .setValidator(validator)
                .setMessageConverters(new MappingJackson2HttpMessageConverter(mapper))
                .build();
    }

    @Test
    void successEnvelopeHasAllFields() throws Exception {
        mvc.perform(get("/t/ok"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.hello").value("world"))
                .andExpect(jsonPath("$.error").doesNotExist())
                .andExpect(jsonPath("$.timestamp").isString());
        // null error is still serialized as a key
        String json = mvc.perform(get("/t/ok")).andReturn().getResponse().getContentAsString();
        assertThat(json).contains("\"error\":null");
    }

    @Test
    void apiExceptionsMapToTheirStatusAndCode() throws Exception {
        expectError("/t/notfound", 404, "NOT_FOUND", "Product not found");
        expectError("/t/bad", 400, "BAD_REQUEST", "Nope");
        expectError("/t/conflict", 409, "EMAIL_TAKEN", "Email already registered");
        expectError("/t/forbidden", 403, "FORBIDDEN", "Not yours");
        expectError("/t/unauthorized", 401, "INVALID_CREDENTIALS", "Invalid email or password");
        expectError("/t/rule", 422, "OUT_OF_STOCK", "Only 2 left");
    }

    @Test
    void beanValidationReturnsFieldErrors() throws Exception {
        mvc.perform(post("/t/validate").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"\",\"qty\":0,\"phone\":\"12345\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.error.fieldErrors.length()").value(3))
                .andExpect(jsonPath("$.error.fieldErrors[?(@.field=='name')].message").value("Name is required"))
                .andExpect(jsonPath("$.error.fieldErrors[?(@.field=='qty')].message")
                        .value("Quantity must be at least 1"))
                .andExpect(jsonPath("$.error.fieldErrors[?(@.field=='phone')]").exists());
    }

    @Test
    void validRequestPasses() throws Exception {
        mvc.perform(post("/t/validate").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Asha\",\"qty\":2,\"phone\":\"9876543210\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void constraintViolationExceptionIsMappedTo400() throws Exception {
        mvc.perform(get("/t/constraint"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.error.fieldErrors[?(@.field=='name')]").exists())
                .andExpect(jsonPath("$.error.fieldErrors[?(@.field=='qty')]").exists());
    }

    @Test
    void unreadableBodyIs400() throws Exception {
        mvc.perform(post("/t/validate").contentType(MediaType.APPLICATION_JSON).content("{not json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("MALFORMED_REQUEST"));
        mvc.perform(post("/t/validate").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"A\",\"qty\":\"many\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("MALFORMED_REQUEST"));
    }

    @Test
    void typeMismatchIs400WithParameterName() throws Exception {
        mvc.perform(get("/t/typed/abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_PARAMETER"))
                .andExpect(jsonPath("$.error.fieldErrors[0].field").value("id"));
    }

    @Test
    void missingRequestParameterIs400() throws Exception {
        mvc.perform(get("/t/param"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("BAD_REQUEST"));
    }

    @Test
    void unknownResourceIs404InEnvelope() throws Exception {
        mvc.perform(get("/t/does-not-exist"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("NOT_FOUND"));
    }

    @Test
    void wrongMethodIs405WithAllowHeader() throws Exception {
        mvc.perform(post("/t/ok"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(header().exists("Allow"))
                .andExpect(jsonPath("$.error.code").value("METHOD_NOT_ALLOWED"));
    }

    @Test
    void accessDeniedIs403ForSignedInUsersWithoutLeakingDetails() throws Exception {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                new UserPrincipal(5L, "c@example.com", Set.of("CUSTOMER")), null,
                List.of(new SimpleGrantedAuthority("ROLE_CUSTOMER"))));
        String body = mvc.perform(get("/t/denied"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("FORBIDDEN"))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("ROLE_ADMIN");
    }

    @Test
    void accessDeniedForAnonymousCallersIs401() throws Exception {
        mvc.perform(get("/t/denied"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));
        SecurityContextHolder.getContext().setAuthentication(new AnonymousAuthenticationToken(
                "key", "anonymousUser", List.of(new SimpleGrantedAuthority("ROLE_ANONYMOUS"))));
        mvc.perform(get("/t/denied")).andExpect(status().isUnauthorized());
    }

    @Test
    void optimisticLockIs409() throws Exception {
        mvc.perform(get("/t/optimistic"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("CONCURRENT_UPDATE"));
    }

    @Test
    void dataIntegrityIs409WithoutLeakingSql() throws Exception {
        String body = mvc.perform(get("/t/integrity"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("DATA_INTEGRITY"))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("Duplicate entry").doesNotContain("uk_email");
    }

    @Test
    void unexpectedExceptionIs500WithSafeMessage() throws Exception {
        String body = mvc.perform(get("/t/boom"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("INTERNAL_ERROR"))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("hunter2").doesNotContain("secret-host");
    }

    private void expectError(String path, int status, String code, String message) throws Exception {
        String json = mvc.perform(get(path)).andReturn().getResponse().getContentAsString();
        assertThat(json).contains("\"data\":null").contains("\"success\":false");
        mvc.perform(get(path))
                .andExpect(status().is(status))
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.data").doesNotExist())
                .andExpect(jsonPath("$.error.code").value(code))
                .andExpect(jsonPath("$.error.message").value(message))
                .andExpect(jsonPath("$.timestamp").isString());
    }
}
