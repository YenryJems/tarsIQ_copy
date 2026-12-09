package edu.citu.tarsiq.auth;

import edu.citu.tarsiq.config.TarsIQProperties;
import edu.citu.tarsiq.auth.dto.ChangePasswordRequest;
import edu.citu.tarsiq.auth.dto.CurrentUserResponse;
import edu.citu.tarsiq.auth.dto.LoginRequest;
import edu.citu.tarsiq.auth.dto.RegisterRequest;
import edu.citu.tarsiq.auth.dto.UpdateProfileRequest;
import edu.citu.tarsiq.auth.entity.Role;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.auth.repository.UserRepository;
import edu.citu.tarsiq.auth.security.AuthResult;
import edu.citu.tarsiq.auth.security.JwtService;
import edu.citu.tarsiq.auth.security.RefreshTokenService;
import edu.citu.tarsiq.common.exception.BadRequestException;
import edu.citu.tarsiq.common.exception.ConflictException;
import edu.citu.tarsiq.common.mail.EmailService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private JwtService jwtService;
    @Mock private AuthenticationManager authenticationManager;
    @Mock private RefreshTokenService refreshTokenService;
    @Mock private EmailService emailService;

    private TarsIQProperties properties;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        properties = new TarsIQProperties();
        properties.getJwt().setAccessExpirationMs(900_000L);
        authService = new AuthService(
                userRepository, passwordEncoder, jwtService, authenticationManager,
                refreshTokenService, properties, emailService
        );
    }

    @Test
    @DisplayName("Registration creates a general USER account with normalized email and BCrypt password")
    void registersUser() {
        RegisterRequest request = new RegisterRequest(
                " Briar ", " Elemino ", "BRIAR@EXAMPLE.COM", "strong-password"
        );
        when(userRepository.existsByEmail("briar@example.com")).thenReturn(false);
        when(passwordEncoder.encode("strong-password")).thenReturn("$2a$12$hashed-value");
        when(userRepository.saveAndFlush(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
        authService.register(request);

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).saveAndFlush(captor.capture());
        User saved = captor.getValue();
        assertEquals("Briar", saved.getFirstName());
        assertEquals("Elemino", saved.getLastName());
        assertEquals("briar@example.com", saved.getEmail());
        assertEquals("$2a$12$hashed-value", saved.getPasswordHash());
        assertEquals(Role.USER, saved.getRole());
        assertFalse(saved.isEmailVerified());
        assertNotNull(saved.getEmailVerificationTokenHash());
        assertNotNull(saved.getEmailVerificationExpiresAt());
        verify(emailService).sendHtmlEmail(
                eq("briar@example.com"), eq("Verify your tarsIQ account"), contains("/verify-account?token=")
        );
        verifyNoInteractions(jwtService, refreshTokenService);
    }

    @Test
    @DisplayName("Registration rejects an email that is already registered")
    void rejectsDuplicateEmail() {
        RegisterRequest request = new RegisterRequest(
                "Briar", "Elemino", "briar@example.com", "strong-password"
        );
        when(userRepository.existsByEmail("briar@example.com")).thenReturn(true);

        assertThrows(ConflictException.class, () -> authService.register(request));
        verify(userRepository, never()).saveAndFlush(any(User.class));
    }

    @Test
    @DisplayName("Email verification activates the account and consumes the token")
    void verifiesEmailAndConsumesToken() {
        String rawToken = "verification-token";
        User user = User.builder()
                .id(9L)
                .email("briar@example.com")
                .emailVerified(false)
                .emailVerificationTokenHash(hashToken(rawToken))
                .emailVerificationExpiresAt(Instant.now().plusSeconds(60))
                .build();
        when(userRepository.findByEmailVerificationTokenHash(hashToken(rawToken))).thenReturn(java.util.Optional.of(user));

        authService.verifyEmail(rawToken);

        assertTrue(user.isEmailVerified());
        assertNull(user.getEmailVerificationTokenHash());
        assertNull(user.getEmailVerificationExpiresAt());
        assertNull(user.getEmailVerificationSentAt());
        verify(userRepository).save(user);
    }

    @Test
    @DisplayName("Email verification rejects expired tokens")
    void rejectsExpiredVerificationToken() {
        String rawToken = "expired-verification-token";
        User user = User.builder()
                .email("briar@example.com")
                .emailVerified(false)
                .emailVerificationTokenHash(hashToken(rawToken))
                .emailVerificationExpiresAt(Instant.now().minusSeconds(1))
                .build();
        when(userRepository.findByEmailVerificationTokenHash(hashToken(rawToken))).thenReturn(java.util.Optional.of(user));

        assertThrows(BadRequestException.class, () -> authService.verifyEmail(rawToken));
        assertFalse(user.isEmailVerified());
        verify(userRepository, never()).save(user);
    }

    @Test
    @DisplayName("Resending verification sends a new email only for an unverified account")
    void resendsVerificationForUnverifiedAccount() {
        User user = User.builder()
                .email("briar@example.com")
                .emailVerified(false)
                .build();
        when(userRepository.findByEmail("briar@example.com")).thenReturn(java.util.Optional.of(user));

        authService.resendVerification("BRIAR@EXAMPLE.COM");

        assertNotNull(user.getEmailVerificationTokenHash());
        verify(emailService).sendHtmlEmail(eq("briar@example.com"), any(), contains("/verify-account?token="));
    }

    @Test
    @DisplayName("Resending verification does not reveal unknown email addresses")
    void resendVerificationIgnoresUnknownEmail() {
        when(userRepository.findByEmail("unknown@example.com")).thenReturn(java.util.Optional.empty());

        assertDoesNotThrow(() -> authService.resendVerification("unknown@example.com"));
        verifyNoInteractions(emailService);
    }

    @Test
    @DisplayName("Resending verification is limited to once per minute")
    void throttlesVerificationResend() {
        User user = User.builder()
                .email("briar@example.com")
                .emailVerified(false)
                .emailVerificationSentAt(Instant.now())
                .build();
        when(userRepository.findByEmail("briar@example.com")).thenReturn(java.util.Optional.of(user));

        authService.resendVerification("briar@example.com");

        verifyNoInteractions(emailService);
    }

    @Test
    @DisplayName("Login authenticates normalized email and returns fresh tokens")
    void logsIn() {
        User user = User.builder().id(7L).firstName("Briar").lastName("Elemino")
                .email("briar@example.com").passwordHash("hashed").role(Role.USER).build();
        when(authenticationManager.authenticate(any(UsernamePasswordAuthenticationToken.class)))
                .thenReturn(new UsernamePasswordAuthenticationToken(user, null, user.getAuthorities()));
        when(jwtService.generateAccessToken(user)).thenReturn("access");
        when(refreshTokenService.createRefreshToken(user, true)).thenReturn("refresh");

        AuthResult result = authService.login(new LoginRequest(
                "BRIAR@EXAMPLE.COM",
                "strong-password",
                true
        ));

        assertEquals("access", result.response().accessToken());
        assertEquals("refresh", result.refreshToken());
        assertTrue(result.rememberMe());
        verify(authenticationManager).authenticate(argThat(authentication ->
                "briar@example.com".equals(authentication.getName())
                        && "strong-password".equals(authentication.getCredentials())));
    }

    @Test
    @DisplayName("Login creates a session-only refresh token when Remember me is unchecked")
    void logsInWithoutRememberingSession() {
        User user = User.builder().id(7L).email("briar@example.com").role(Role.USER).build();
        when(authenticationManager.authenticate(any(UsernamePasswordAuthenticationToken.class)))
                .thenReturn(new UsernamePasswordAuthenticationToken(user, null, user.getAuthorities()));
        when(jwtService.generateAccessToken(user)).thenReturn("access");
        when(refreshTokenService.createRefreshToken(user, false)).thenReturn("refresh");

        AuthResult result = authService.login(new LoginRequest(
                "briar@example.com",
                "strong-password",
                false
        ));

        assertFalse(result.rememberMe());
        verify(refreshTokenService).createRefreshToken(user, false);
    }

    @Test
    @DisplayName("Refresh rotates the cookie token and issues a new access token")
    void refreshesSession() {
        User user = User.builder().id(8L).firstName("Briar").lastName("Elemino")
                .email("briar@example.com").role(Role.USER).build();
        when(refreshTokenService.rotateRefreshToken("old-refresh"))
                .thenReturn(new RefreshTokenService.RotationResult("new-refresh", user, true));
        when(jwtService.generateAccessToken(user)).thenReturn("new-access");

        AuthResult result = authService.refresh("old-refresh");

        assertEquals("new-access", result.response().accessToken());
        assertEquals("new-refresh", result.refreshToken());
        assertTrue(result.rememberMe());
    }

    @Test
    @DisplayName("Logout revokes the supplied refresh token")
    void logsOut() {
        authService.logout("refresh-to-revoke");
        verify(refreshTokenService).revokeToken("refresh-to-revoke");
    }

    @Test
    @DisplayName("Forgot password sends an HTML reset link for verified accounts and resetPassword updates password & revokes sessions")
    void handlesForgotAndResetPassword() {
        User user = User.builder()
                .id(12L).firstName("Briar").lastName("Elemino")
                .email("briar@example.com").emailVerified(true).passwordHash("old-hash")
                .role(Role.USER).build();
        when(userRepository.findByEmail("briar@example.com")).thenReturn(java.util.Optional.of(user));

        authService.requestPasswordReset("BRIAR@EXAMPLE.COM");

        assertNotNull(user.getPasswordResetTokenHash());
        assertNotNull(user.getPasswordResetExpiresAt());
        verify(emailService).sendHtmlEmail(
                eq("briar@example.com"),
                eq("Reset your tarsIQ password"),
                contains("/reset-password?token=")
        );

        String rawToken = "valid-reset-token";
        user.setPasswordResetTokenHash(hashToken(rawToken));
        user.setPasswordResetExpiresAt(Instant.now().plusSeconds(300));
        when(userRepository.findByPasswordResetTokenHash(hashToken(rawToken))).thenReturn(java.util.Optional.of(user));
        when(passwordEncoder.encode("NewSecure123")).thenReturn("$2a$12$new-hash");

        authService.resetPassword(rawToken, "NewSecure123");

        assertEquals("$2a$12$new-hash", user.getPasswordHash());
        assertNull(user.getPasswordResetTokenHash());
        verify(refreshTokenService).revokeAllForUser(user);
        verify(emailService).sendHtmlEmail(
                eq("briar@example.com"),
                eq("Your tarsIQ password was updated"),
                any()
        );
    }

    @Test
    @DisplayName("Profile update stages pending changes, emails confirmation link, and commits only after confirmProfileChange")
    void verifiesProfileChangesViaEmailToken() {
        User user = User.builder()
                .id(15L).firstName("Briar").lastName("Elemino")
                .email("briar@example.com").emailVerified(true).emailNotificationsEnabled(true)
                .role(Role.USER).build();
        when(userRepository.findByEmail("briar@example.com")).thenReturn(java.util.Optional.of(user));

        authService.requestProfileChange(
                "briar@example.com",
                new UpdateProfileRequest("Briar Updated", "Cruz", false)
        );

        // Live name is NOT changed yet until email link is clicked
        assertEquals("Briar", user.getFirstName());
        assertEquals("Briar Updated", user.getPendingFirstName());
        assertNotNull(user.getProfileChangeTokenHash());
        verify(emailService).sendHtmlEmail(
                eq("briar@example.com"),
                eq("Confirm your tarsIQ profile changes"),
                contains("/settings?profileToken=")
        );

        String rawToken = "profile-confirm-token";
        user.setProfileChangeTokenHash(hashToken(rawToken));
        user.setProfileChangeExpiresAt(Instant.now().plusSeconds(300));
        when(userRepository.findByProfileChangeTokenHash(hashToken(rawToken))).thenReturn(java.util.Optional.of(user));

        CurrentUserResponse updated = authService.confirmProfileChange(rawToken);

        assertEquals("Briar Updated", updated.firstName());
        assertEquals("Cruz", updated.lastName());
        assertFalse(updated.emailNotificationsEnabled());
        assertNull(user.getProfileChangeTokenHash());
        assertNull(user.getPendingFirstName());
    }

    @Test
    @DisplayName("Change password rejects wrong current password and updates hash + revokes sessions on match")
    void changesPasswordAfterVerifyingCurrentPassword() {
        User user = User.builder()
                .id(16L).firstName("Briar").lastName("Elemino")
                .email("briar@example.com").passwordHash("current-hash").role(Role.USER).build();
        when(userRepository.findByEmail("briar@example.com")).thenReturn(java.util.Optional.of(user));
        when(passwordEncoder.matches("wrong-pass", "current-hash")).thenReturn(false);

        assertThrows(BadRequestException.class, () ->
                authService.changePassword("briar@example.com", new ChangePasswordRequest("wrong-pass", "NewPass123")));

        when(passwordEncoder.matches("old-pass", "current-hash")).thenReturn(true);
        when(passwordEncoder.encode("NewPass123")).thenReturn("new-bcrypt-hash");
        when(refreshTokenService.createRefreshToken(user, true)).thenReturn("fresh-refresh-token");

        String freshToken = authService.changePassword("briar@example.com", new ChangePasswordRequest("old-pass", "NewPass123"));

        assertEquals("new-bcrypt-hash", user.getPasswordHash());
        assertEquals("fresh-refresh-token", freshToken);
        verify(refreshTokenService).revokeAllForUser(user);
        verify(refreshTokenService).createRefreshToken(user, true);
        verify(emailService).sendHtmlEmail(eq("briar@example.com"), eq("Your tarsIQ password was updated"), any());
    }

    private String hashToken(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(rawToken.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }
}
