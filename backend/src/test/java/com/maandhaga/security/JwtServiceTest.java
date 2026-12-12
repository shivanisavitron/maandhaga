package com.maandhaga.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.Set;

import org.junit.jupiter.api.Test;

class JwtServiceTest {

    private static final String SECRET = "unit-test-secret-unit-test-secret-0123456789";

    private static JwtProperties props(String secret) {
        JwtProperties p = new JwtProperties();
        p.setSecret(secret);
        p.setAccessTtlMinutes(15);
        return p;
    }

    @Test
    void roundTripsIdEmailAndRoles() {
        JwtService service = new JwtService(props(SECRET));
        String token = service.generateAccessToken(42L, "a@b.co", Set.of("ADMIN", "CUSTOMER"));

        UserPrincipal principal = service.parse(token).orElseThrow();
        assertThat(principal.id()).isEqualTo(42L);
        assertThat(principal.email()).isEqualTo("a@b.co");
        assertThat(principal.roles()).containsExactlyInAnyOrder("ADMIN", "CUSTOMER");
        assertThat(service.accessTtlSeconds()).isEqualTo(900);
    }

    @Test
    void expiredTokenIsRejected() {
        Instant start = Instant.parse("2026-01-01T10:00:00Z");
        JwtService issuer = new JwtService(props(SECRET), Clock.fixed(start, ZoneOffset.UTC));
        String token = issuer.generateAccessToken(1L, "a@b.co", Set.of("CUSTOMER"));

        JwtService justBefore = new JwtService(props(SECRET),
                Clock.fixed(start.plus(Duration.ofMinutes(14)), ZoneOffset.UTC));
        JwtService justAfter = new JwtService(props(SECRET),
                Clock.fixed(start.plus(Duration.ofMinutes(16)), ZoneOffset.UTC));
        assertThat(justBefore.parse(token)).isPresent();
        assertThat(justAfter.parse(token)).isEmpty();
    }

    @Test
    void tamperedOrForeignTokensAreRejected() {
        JwtService service = new JwtService(props(SECRET));
        String token = service.generateAccessToken(1L, "a@b.co", Set.of("CUSTOMER"));

        String[] parts = token.split("\\.");
        String forgedPayload = Base64.getUrlEncoder().withoutPadding().encodeToString(
                "{\"sub\":\"1\",\"iss\":\"maandhaga\",\"roles\":[\"SUPER_ADMIN\"],\"exp\":4102444800}"
                        .getBytes(StandardCharsets.UTF_8));
        assertThat(service.parse(parts[0] + "." + forgedPayload + "." + parts[2])).isEmpty();

        JwtService other = new JwtService(props("another-secret-another-secret-0123456789ab"));
        assertThat(other.parse(token)).isEmpty();

        JwtProperties wrongIssuer = props(SECRET);
        wrongIssuer.setIssuer("someone-else");
        assertThat(new JwtService(wrongIssuer).parse(token)).isEmpty();

        assertThat(service.parse("not-a-jwt")).isEmpty();
        assertThat(service.parse("")).isEmpty();
        assertThat(service.parse(null)).isEmpty();
    }

    @Test
    void unsignedTokenIsRejected() {
        JwtService service = new JwtService(props(SECRET));
        String header = Base64.getUrlEncoder().withoutPadding().encodeToString(
                "{\"alg\":\"none\"}".getBytes(StandardCharsets.UTF_8));
        String payload = Base64.getUrlEncoder().withoutPadding().encodeToString(
                "{\"sub\":\"1\",\"iss\":\"maandhaga\",\"exp\":4102444800}".getBytes(StandardCharsets.UTF_8));
        assertThat(service.parse(header + "." + payload + ".")).isEmpty();
    }

    @Test
    void secretMustBeAtLeast32BytesAndMayBeBase64() {
        assertThatThrownBy(() -> new JwtService(props("too-short"))).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new JwtService(props(" "))).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new JwtService(props(null))).isInstanceOf(IllegalStateException.class);

        byte[] raw = new byte[48];
        for (int i = 0; i < raw.length; i++) {
            raw[i] = (byte) (i * 7 + 3);
        }
        String base64 = Base64.getEncoder().encodeToString(raw);
        JwtService service = new JwtService(props(base64));
        assertThat(service.parse(service.generateAccessToken(5L, "x@y.z", Set.of("CUSTOMER")))).isPresent();
        // the .env.example placeholder is plain text that is not valid standard Base64: used as-is
        assertThat(new JwtService(props("change-me-generate-a-long-random-secret"))).isNotNull();
    }

    @Test
    void authenticationNameIsTheUserIdString() {
        JwtAuthentication auth = new JwtAuthentication(new UserPrincipal(77L, "a@b.co", Set.of("ADMIN")));
        assertThat(auth.getName()).isEqualTo("77");
        assertThat(auth.isAuthenticated()).isTrue();
        assertThat(auth.getAuthorities()).extracting(Object::toString).containsExactly("ROLE_ADMIN");
        assertThat(auth.getPrincipal().id()).isEqualTo(77L);
    }

    @Test
    void tokenHasherProducesUniqueTokensAndStableHexDigests() {
        String a = TokenHasher.newToken();
        String b = TokenHasher.newToken();
        assertThat(a).isNotEqualTo(b).hasSize(43);
        assertThat(TokenHasher.sha256("abc"))
                .isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }
}
