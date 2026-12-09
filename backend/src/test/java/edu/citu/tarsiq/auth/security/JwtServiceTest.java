package edu.citu.tarsiq.auth.security;

import edu.citu.tarsiq.config.TarsIQProperties;
import edu.citu.tarsiq.auth.entity.Role;
import edu.citu.tarsiq.auth.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class JwtServiceTest {

    private JwtService jwtService;
    private TarsIQProperties properties;
    private User testUser;

    @BeforeEach
    void setUp() {
        properties = new TarsIQProperties();
        properties.getJwt().setSecret("a-very-secure-256-bit-secret-key-for-unit-testing-purposes");
        properties.getJwt().setAccessExpirationMs(60000L); // 1 minute

        jwtService = new JwtService(properties);

        testUser = User.builder()
                .id(42L)
                .firstName("Chrisnel")
                .lastName("Caipang")
                .email("chrisnel@tarsiq.edu.ph")
                .passwordHash("hashed")
                .role(Role.USER)
                .build();
    }

    @Test
    @DisplayName("generateAccessToken creates valid token with expected claims")
    void generatesValidToken() {
        String token = jwtService.generateAccessToken(testUser);
        assertNotNull(token);

        assertEquals("chrisnel@tarsiq.edu.ph", jwtService.extractUsername(token));
        assertEquals(42L, jwtService.extractUserId(token));
        assertEquals("USER", jwtService.extractRole(token));
        assertTrue(jwtService.isTokenValid(token, testUser));
        assertFalse(jwtService.isTokenExpired(token));
    }

    @Test
    @DisplayName("isTokenValid rejects token when username does not match")
    void rejectsInvalidUsername() {
        String token = jwtService.generateAccessToken(testUser);

        User anotherUser = User.builder()
                .id(43L)
                .firstName("Briar")
                .lastName("Elemino")
                .email("briar@tarsiq.edu.ph")
                .role(Role.USER)
                .build();

        assertFalse(jwtService.isTokenValid(token, anotherUser));
    }

    @Test
    @DisplayName("isTokenValid returns false for malformed token string")
    void returnsFalseForMalformedToken() {
        assertFalse(jwtService.isTokenValid("not.a.valid.jwt", testUser));
    }

    @Test
    @DisplayName("isTokenValid rejects token when user account is disabled")
    void rejectsDisabledUser() {
        String token = jwtService.generateAccessToken(testUser);
        testUser.setEmailVerified(false);
        assertFalse(jwtService.isTokenValid(token, testUser));
    }
}

