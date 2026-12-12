package com.maandhaga.security;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import lombok.Getter;
import lombok.Setter;

/** {@code maandhaga.auth.*}: cookie, reset-token and throttling settings. */
@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "maandhaga.auth")
public class AuthProperties {

    private String refreshCookieName = "md_refresh";
    /** Forces the Secure cookie flag; it is also enabled by the prod profile and by server.ssl.enabled. */
    private boolean cookieSecure;
    private long resetTokenMinutes = 30;
    private int loginMaxFailuresPerIpEmail = 5;
    private int loginMaxFailuresPerEmail = 20;
    private int loginMaxFailuresPerIp = 60;
    private long loginWindowMinutes = 15;
    private int forgotMaxPerIp = 10;
    private int forgotMaxPerEmail = 3;
}
