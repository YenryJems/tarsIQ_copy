package edu.citu.tarsiq.auth.security;

import edu.citu.tarsiq.config.ApiRateLimitFilter;
import edu.citu.tarsiq.config.CorsConfig;
import edu.citu.tarsiq.config.SecurityConfig;
import edu.citu.tarsiq.config.TarsIQProperties;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;

import static org.assertj.core.api.Assertions.assertThat;

@ExtendWith(MockitoExtension.class)
class SecurityConfigTest {

    @Mock
    private ApiRateLimitFilter apiRateLimitFilter;

    @Mock
    private JwtAuthFilter jwtAuthFilter;

    @Mock
    private UserDetailsService userDetailsService;

    @Mock
    private CorsConfigurationSource corsConfigurationSource;

    @Test
    @DisplayName("PasswordEncoder should encode and verify raw passwords with BCrypt")
    void passwordEncoder_shouldEncodeAndVerify() {
        SecurityConfig config = new SecurityConfig(apiRateLimitFilter, jwtAuthFilter, userDetailsService, corsConfigurationSource);
        PasswordEncoder encoder = config.passwordEncoder();

        String rawPassword = "P@ssw0rdSecure!";
        String encoded = encoder.encode(rawPassword);

        assertThat(encoded).isNotBlank();
        assertThat(encoded).isNotEqualTo(rawPassword);
        assertThat(encoder.matches(rawPassword, encoded)).isTrue();
        assertThat(encoder.matches("wrong-password", encoded)).isFalse();
    }

    @Test
    @DisplayName("AuthenticationProvider should be configured as DaoAuthenticationProvider")
    void authenticationProvider_shouldBeDaoAuthenticationProvider() {
        SecurityConfig config = new SecurityConfig(apiRateLimitFilter, jwtAuthFilter, userDetailsService, corsConfigurationSource);
        AuthenticationProvider provider = config.authenticationProvider();

        assertThat(provider).isInstanceOf(DaoAuthenticationProvider.class);
    }

    @Test
    @DisplayName("CorsConfig should allow credentials and configure origins from properties")
    void corsConfigurationSource_shouldConfigureOriginsAndCredentials() {
        TarsIQProperties props = new TarsIQProperties();
        props.getCors().setAllowedOrigins("http://localhost:5173, http://localhost:3000");

        CorsConfig corsConfig = new CorsConfig(props);
        CorsConfigurationSource source = corsConfig.corsConfigurationSource();

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/auth/login");
        CorsConfiguration config = source.getCorsConfiguration(request);

        assertThat(config).isNotNull();
        assertThat(config.getAllowCredentials()).isTrue();
        assertThat(config.getAllowedOrigins()).containsExactly("http://localhost:5173", "http://localhost:3000");
        assertThat(config.getAllowedMethods()).contains("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS");
        assertThat(config.getAllowedHeaders()).contains("Authorization", "Content-Type");
        assertThat(config.getExposedHeaders()).contains("Authorization").doesNotContain("Set-Cookie");
        assertThat(config.getMaxAge()).isEqualTo(3600L);
    }

    @Test
    @DisplayName("ApiRateLimitFilter returns 429 when auth or AI request limit is exceeded")
    void apiRateLimitFilter_enforcesAuthAndAiLimits() throws Exception {
        ApiRateLimitFilter filter = new ApiRateLimitFilter(true, 2, 1);

        for (int i = 0; i < 2; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/login");
            req.setRemoteAddr("10.0.0.1");
            MockHttpServletResponse res = new MockHttpServletResponse();
            filter.doFilter(req, res, new MockFilterChain());
            assertThat(res.getStatus()).isEqualTo(200);
        }

        MockHttpServletRequest blockedAuth = new MockHttpServletRequest("POST", "/api/auth/login");
        blockedAuth.setRemoteAddr("10.0.0.1");
        MockHttpServletResponse blockedAuthRes = new MockHttpServletResponse();
        filter.doFilter(blockedAuth, blockedAuthRes, new MockFilterChain());
        assertThat(blockedAuthRes.getStatus()).isEqualTo(429);

        MockHttpServletRequest aiReq1 = new MockHttpServletRequest("POST", "/api/rooms/1/quizzes/generate");
        aiReq1.setRemoteAddr("10.0.0.2");
        MockHttpServletResponse aiRes1 = new MockHttpServletResponse();
        filter.doFilter(aiReq1, aiRes1, new MockFilterChain());
        assertThat(aiRes1.getStatus()).isEqualTo(200);

        MockHttpServletRequest aiReq2 = new MockHttpServletRequest("POST", "/api/rooms/1/quizzes/generate");
        aiReq2.setRemoteAddr("10.0.0.2");
        MockHttpServletResponse aiRes2 = new MockHttpServletResponse();
        filter.doFilter(aiReq2, aiRes2, new MockFilterChain());
        assertThat(aiRes2.getStatus()).isEqualTo(429);
    }
}
