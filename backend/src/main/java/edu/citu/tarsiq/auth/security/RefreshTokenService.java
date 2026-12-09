package edu.citu.tarsiq.auth.security;

import edu.citu.tarsiq.auth.security.AuthConstants;
import edu.citu.tarsiq.config.TarsIQProperties;
import edu.citu.tarsiq.auth.entity.RefreshToken;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.auth.repository.RefreshTokenRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseCookie;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class RefreshTokenService {

    public static final String REFRESH_TOKEN_COOKIE_NAME = AuthConstants.REFRESH_TOKEN_COOKIE_NAME;
    private static final Duration CONCURRENT_ROTATION_GRACE = Duration.ofSeconds(10);

    private final RefreshTokenRepository refreshTokenRepository;
    private final TarsIQProperties properties;

    @Transactional
    public String createRefreshToken(User user, boolean rememberMe) {
        String rawToken = UUID.randomUUID() + "." + UUID.randomUUID();
        RefreshToken refreshToken = RefreshToken.builder()
                .user(user)
                .tokenHash(hashToken(rawToken))
                .expiresAt(Instant.now().plusMillis(properties.getJwt().getRefreshExpirationMs()))
                .revoked(false)
                .rememberMe(rememberMe)
                .build();
        refreshTokenRepository.save(refreshToken);
        return rawToken;
    }

    public ResponseCookie createRefreshTokenCookie(String rawToken, boolean rememberMe) {
        ResponseCookie.ResponseCookieBuilder cookie = ResponseCookie.from(REFRESH_TOKEN_COOKIE_NAME, rawToken)
                .httpOnly(true)
                .secure(properties.getAuth().isRefreshCookieSecure())
                .sameSite("Strict")
                .path(AuthConstants.AUTH_API_BASE);
        if (rememberMe) {
            long maxAgeSeconds = properties.getJwt().getRefreshExpirationMs() / 1000L;
            cookie.maxAge(Duration.ofSeconds(maxAgeSeconds));
        }
        return cookie.build();
    }

    public ResponseCookie createCleanRefreshTokenCookie() {
        return ResponseCookie.from(REFRESH_TOKEN_COOKIE_NAME, "")
                .httpOnly(true)
                .secure(properties.getAuth().isRefreshCookieSecure())
                .sameSite("Strict")
                .path(AuthConstants.AUTH_API_BASE)
                .maxAge(Duration.ZERO)
                .build();
    }

    /**
     * A row lock serializes concurrent refresh requests for the same token.
     * Reuse of a revoked token revokes every active refresh session for that user.
     */
    @Transactional(noRollbackFor = BadCredentialsException.class)
    public RotationResult rotateRefreshToken(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new BadCredentialsException("Refresh token is missing or empty");
        }

        RefreshToken existingToken = refreshTokenRepository.findByTokenHash(hashToken(rawToken))
                .orElseThrow(() -> new BadCredentialsException("Invalid refresh token"));

        User user = existingToken.getUser();
        if (user == null || !user.isEnabled()) {
            if (user != null) {
                refreshTokenRepository.revokeAllByUser(user);
            }
            throw new BadCredentialsException("Account is disabled");
        }

        if (existingToken.isRevoked()) {
            Instant revokedAt = existingToken.getRevokedAt();
            boolean withinGraceWindow = revokedAt != null
                    && !existingToken.isExpired()
                    && revokedAt.isAfter(Instant.now().minus(CONCURRENT_ROTATION_GRACE));
            if (withinGraceWindow) {
                boolean rememberMe = existingToken.isRememberMe();
                String replacement = createRefreshToken(user, rememberMe);
                return new RotationResult(replacement, user, rememberMe);
            }
            refreshTokenRepository.revokeAllByUser(user);
            throw new BadCredentialsException("Refresh token reuse detected");
        }
        if (existingToken.isExpired()) {
            existingToken.setRevoked(true);
            throw new BadCredentialsException("Refresh token has expired");
        }

        existingToken.setRevoked(true);
        existingToken.setRevokedAt(Instant.now());
        refreshTokenRepository.save(existingToken);
        boolean rememberMe = existingToken.isRememberMe();
        String replacement = createRefreshToken(user, rememberMe);
        return new RotationResult(replacement, user, rememberMe);
    }

    @Transactional
    public void revokeToken(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            return;
        }
        refreshTokenRepository.findByTokenHash(hashToken(rawToken)).ifPresent(token -> {
            token.setRevoked(true);
            refreshTokenRepository.save(token);
        });
    }

    @Transactional
    public void revokeAllForUser(User user) {
        refreshTokenRepository.revokeAllByUser(user);
    }

    public String hashToken(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(rawToken.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 algorithm is unavailable", exception);
        }
    }

    public record RotationResult(String newRawToken, User user, boolean rememberMe) {}
}
