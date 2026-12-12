package com.maandhaga.config;

import java.util.Arrays;
import java.util.List;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.access.hierarchicalroles.RoleHierarchy;
import org.springframework.security.access.hierarchicalroles.RoleHierarchyImpl;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import com.maandhaga.repository.UserRepository;
import com.maandhaga.security.JwtAuthFilter;
import com.maandhaga.security.JwtService;
import com.maandhaga.security.RestAccessDeniedHandler;
import com.maandhaga.security.RestAuthenticationEntryPoint;

import jakarta.servlet.DispatcherType;

/**
 * Stateless JWT security. The rules below are the table in docs/PLAN.md section 3; other tasks must not edit this
 * file (put endpoints under the documented paths and they are covered).
 */
@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    private static final String API = "/api/v1";

    private static final String[] PUBLIC_PATHS = {
            "/actuator/health", "/actuator/health/**", "/actuator/info",
            "/v3/api-docs", "/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html",
            "/media/**", "/placeholders/**", "/error"
    };

    private static final String[] PUBLIC_AUTH_POSTS = {
            API + "/auth/register", API + "/auth/login", API + "/auth/refresh", API + "/auth/logout",
            API + "/auth/forgot-password", API + "/auth/reset-password"
    };

    private static final String[] PUBLIC_CATALOG_GETS = {
            API + "/categories/**", API + "/products/**", API + "/home/**", API + "/site/**", API + "/pages/**"
    };

    private static final String[] SUPER_ADMIN_PATHS = {
            API + "/admin/cms/**", API + "/admin/settings/**", API + "/admin/users/**"
    };

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http,
            @Qualifier("corsConfigurationSource") CorsConfigurationSource cors,
            JwtService jwtService, UserRepository userRepository,
            RestAuthenticationEntryPoint entryPoint, RestAccessDeniedHandler accessDeniedHandler) throws Exception {
        http
                .cors(c -> c.configurationSource(cors))
                // Stateless bearer-token API. The refresh cookie is SameSite=Lax and only sent to /api/v1/auth,
                // and no state-changing endpoint reads cookies other than refresh/logout, so CSRF tokens add nothing.
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .addFilterBefore(new JwtAuthFilter(jwtService, userRepository), UsernamePasswordAuthenticationFilter.class)
                // Anonymous -> 401, authenticated but not allowed -> 403, both as the ApiResponse envelope.
                .exceptionHandling(e -> e.authenticationEntryPoint(entryPoint).accessDeniedHandler(accessDeniedHandler))
                .authorizeHttpRequests(auth -> auth
                        // Error/forward dispatches must not be re-secured (they would turn every 404/500 into 401).
                        .dispatcherTypeMatchers(DispatcherType.ERROR, DispatcherType.FORWARD).permitAll()
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(PUBLIC_PATHS).permitAll()
                        .requestMatchers(HttpMethod.POST, PUBLIC_AUTH_POSTS).permitAll()
                        .requestMatchers(HttpMethod.GET, PUBLIC_CATALOG_GETS).permitAll()
                        .requestMatchers(HttpMethod.POST, API + "/newsletter/subscribe").permitAll()
                        .requestMatchers(HttpMethod.POST, API + "/payments/webhook/**").permitAll()
                        .requestMatchers(SUPER_ADMIN_PATHS).hasRole("SUPER_ADMIN")
                        .requestMatchers(API + "/admin/**").hasRole("ADMIN")
                        .requestMatchers(API + "/**").authenticated()
                        .anyRequest().authenticated());
        return http.build();
    }

    /** SUPER_ADMIN inherits ADMIN, which inherits CUSTOMER (used by URL rules and method security). */
    @Bean
    static RoleHierarchy roleHierarchy() {
        return RoleHierarchyImpl.fromHierarchy("ROLE_SUPER_ADMIN > ROLE_ADMIN\nROLE_ADMIN > ROLE_CUSTOMER");
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(
            @Value("${maandhaga.cors.allowed-origins}") String allowedOrigins) {
        CorsConfiguration config = new CorsConfiguration();
        List<String> origins = Arrays.stream(allowedOrigins.split(","))
                .map(String::trim).filter(s -> !s.isEmpty()).toList();
        config.setAllowedOrigins(origins);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept"));
        config.setAllowCredentials(true); // refresh-token cookie
        config.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}
