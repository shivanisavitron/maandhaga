package com.maandhaga.security;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import lombok.Getter;
import lombok.Setter;

/** {@code maandhaga.jwt.*}: signing secret (env JWT_SECRET) and token lifetimes. */
@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "maandhaga.jwt")
public class JwtProperties {

    /** At least 32 bytes. Base64 (standard alphabet) is decoded, anything else is used as UTF-8 text. */
    private String secret;
    private String issuer = "maandhaga";
    private long accessTtlMinutes = 15;
    private long refreshTtlDays = 7;
}
