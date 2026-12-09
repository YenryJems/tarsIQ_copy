package edu.citu.tarsiq.auth.security;

import edu.citu.tarsiq.config.TarsIQProperties;
import edu.citu.tarsiq.auth.entity.RefreshToken;
import edu.citu.tarsiq.auth.entity.Role;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.auth.repository.RefreshTokenRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseCookie;
import org.springframework.security.authentication.BadCredentialsException;

import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RefreshTokenServiceTest {

    @Mock
    private RefreshTokenRepository refreshTokenRepository;

    private RefreshTokenService refreshTokenService;
    private TarsIQProperties properties;
    private User testUser;

    @BeforeEach
    void setUp() {
        properties = new TarsIQProperties();
        properties.getJwt().setRefreshExpirationMs(604800000L); // 7 days

        refreshTokenService = new RefreshTokenService(refreshTokenRepository, properties);

        testUser = User.builder()
                .id(1L)
                .firstName("Chrisnel")
                .lastName("Caipang")
                .email("chrisnel@tarsiq.edu.ph")
                .role(Role.USER)
                .build();
    }

    @Test
    @DisplayName("createRefreshToken persists hashed token and returns raw token")
    void createsHashedRefreshToken() {
        String rawToken = refreshTokenService.createRefreshToken(testUser, true);
        assertNotNull(rawToken);

        ArgumentCaptor<RefreshToken> captor = ArgumentCaptor.forClass(RefreshToken.class);
        verify(refreshTokenRepository).save(captor.capture());

        RefreshToken saved = captor.getValue();
        assertEquals(testUser, saved.getUser());
        assertEquals(refreshTokenService.hashToken(rawToken), saved.getTokenHash());
        assertTrue(saved.isRememberMe());
        assertFalse(saved.isRevoked());
        assertTrue(saved.getExpiresAt().isAfter(Instant.now()));
    }

    @Test
    @DisplayName("createRefreshTokenCookie sets HttpOnly, Secure, SameSite=Strict on path /api/auth")
    void createsSecureHttpOnlyCookie() {
        ResponseCookie cookie = refreshTokenService.createRefreshTokenCookie("raw-token-sample", true);

        assertEquals(RefreshTokenService.REFRESH_TOKEN_COOKIE_NAME, cookie.getName());
        assertEquals("raw-token-sample", cookie.getValue());
        assertTrue(cookie.isHttpOnly());
        assertTrue(cookie.isSecure());
        assertEquals("Strict", cookie.getSameSite());
        assertEquals("/api/auth", cookie.getPath());
        assertEquals(604800L, cookie.getMaxAge().getSeconds());
    }

    @Test
    @DisplayName("createRefreshTokenCookie creates a session cookie when Remember me is unchecked")
    void createsSessionRefreshCookie() {
        ResponseCookie cookie = refreshTokenService.createRefreshTokenCookie("raw-token-sample", false);

        assertEquals(-1L, cookie.getMaxAge().getSeconds());
    }

    @Test
    @DisplayName("rotateRefreshToken revokes old token and issues a new token")
    void rotatesTokenSuccessfully() {
        String rawToken = "old-raw-token";
        String tokenHash = refreshTokenService.hashToken(rawToken);

        RefreshToken existing = RefreshToken.builder()
                .id(10L)
                .user(testUser)
                .tokenHash(tokenHash)
                .expiresAt(Instant.now().plusSeconds(3600))
                .revoked(false)
                .rememberMe(true)
                .build();

        when(refreshTokenRepository.findByTokenHash(tokenHash)).thenReturn(Optional.of(existing));

        RefreshTokenService.RotationResult result = refreshTokenService.rotateRefreshToken(rawToken);

        assertNotNull(result.newRawToken());
        assertEquals(testUser, result.user());
        assertTrue(result.rememberMe());
        assertTrue(existing.isRevoked());
        verify(refreshTokenRepository).save(existing);
    }

    @Test
    @DisplayName("rotateRefreshToken rejects an expired token without revoking other sessions")
    void rejectsExpiredTokenWithoutRevokingOtherSessions() {
        String rawToken = "expired-token";
        String tokenHash = refreshTokenService.hashToken(rawToken);
        RefreshToken expired = RefreshToken.builder()
                .id(12L)
                .user(testUser)
                .tokenHash(tokenHash)
                .expiresAt(Instant.now().minusSeconds(60))
                .revoked(false)
                .rememberMe(true)
                .build();
        when(refreshTokenRepository.findByTokenHash(tokenHash)).thenReturn(Optional.of(expired));

        assertThrows(BadCredentialsException.class, () -> refreshTokenService.rotateRefreshToken(rawToken));
        assertTrue(expired.isRevoked());
        verify(refreshTokenRepository, never()).revokeAllByUser(testUser);
    }

    @Test
    @DisplayName("rotateRefreshToken rejects revoked token and revokes all user tokens for security")
    void rejectsRevokedTokenAndRevokesAll() {
        String rawToken = "revoked-token";
        String tokenHash = refreshTokenService.hashToken(rawToken);

        RefreshToken revoked = RefreshToken.builder()
                .id(11L)
                .user(testUser)
                .tokenHash(tokenHash)
                .expiresAt(Instant.now().plusSeconds(3600))
                .revoked(true)
                .rememberMe(true)
                .build();

        when(refreshTokenRepository.findByTokenHash(tokenHash)).thenReturn(Optional.of(revoked));

        assertThrows(BadCredentialsException.class, () -> refreshTokenService.rotateRefreshToken(rawToken));
        verify(refreshTokenRepository).revokeAllByUser(testUser);
    }

    @Test
    @DisplayName("rotateRefreshToken allows concurrent multi-tab rotation within grace window without revoking all sessions")
    void allowsConcurrentRotationWithinGraceWindow() {
        String rawToken = "recently-rotated-token";
        String tokenHash = refreshTokenService.hashToken(rawToken);

        RefreshToken recentlyRotated = RefreshToken.builder()
                .id(15L)
                .user(testUser)
                .tokenHash(tokenHash)
                .expiresAt(Instant.now().plusSeconds(3600))
                .revoked(true)
                .revokedAt(Instant.now().minusSeconds(2))
                .build();

        when(refreshTokenRepository.findByTokenHash(tokenHash)).thenReturn(Optional.of(recentlyRotated));

        RefreshTokenService.RotationResult result = refreshTokenService.rotateRefreshToken(rawToken);

        assertNotNull(result.newRawToken());
        assertEquals(testUser, result.user());
        verify(refreshTokenRepository, never()).revokeAllByUser(testUser);
    }

    @Test
    @DisplayName("rotateRefreshToken rejects disabled users and revokes all their refresh tokens")
    void rejectsDisabledUserAndRevokesAllTokens() {
        testUser.setEmailVerified(false);
        String rawToken = "disabled-user-token";
        String tokenHash = refreshTokenService.hashToken(rawToken);
        RefreshToken token = RefreshToken.builder()
                .id(16L)
                .user(testUser)
                .tokenHash(tokenHash)
                .expiresAt(Instant.now().plusSeconds(3600))
                .revoked(false)
                .build();
        when(refreshTokenRepository.findByTokenHash(tokenHash)).thenReturn(Optional.of(token));

        assertThrows(BadCredentialsException.class, () -> refreshTokenService.rotateRefreshToken(rawToken));
        verify(refreshTokenRepository).revokeAllByUser(testUser);
    }
}

