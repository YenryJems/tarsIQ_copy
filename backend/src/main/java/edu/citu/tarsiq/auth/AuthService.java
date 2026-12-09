package edu.citu.tarsiq.auth;

import edu.citu.tarsiq.auth.dto.AuthResponse;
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
import edu.citu.tarsiq.common.exception.ForbiddenException;
import edu.citu.tarsiq.common.mail.EmailService;
import edu.citu.tarsiq.config.TarsIQProperties;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Locale;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuthService {

    private static final int BCRYPT_MAX_PASSWORD_BYTES = 72;
    private static final int VERIFICATION_TOKEN_BYTES = 32;
    private static final long VERIFICATION_EXPIRY_HOURS = 24;
    private static final long RESET_AND_PROFILE_EXPIRY_MINUTES = 30;
    private static final long VERIFICATION_RESEND_COOLDOWN_SECONDS = 60;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuthenticationManager authenticationManager;
    private final RefreshTokenService refreshTokenService;
    private final TarsIQProperties properties;
    private final EmailService emailService;

    @Transactional
    public void register(RegisterRequest request) {
        String email = normalizeEmail(request.email());
        validatePasswordLength(request.password());

        if (userRepository.existsByEmail(email)) {
            throw new ConflictException("Email is already in use");
        }

        User user = User.builder()
                .firstName(request.firstName().trim())
                .lastName(request.lastName().trim())
                .email(email)
                .passwordHash(passwordEncoder.encode(request.password()))
                .role(Role.USER)
                .emailVerified(false)
                .build();

        User savedUser;
        try {
            savedUser = userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException exception) {
            throw new ConflictException("Email is already in use", exception);
        }
        sendVerificationEmail(savedUser);
    }

    @Transactional
    public void verifyEmail(String rawToken) {
        User user = userRepository.findByEmailVerificationTokenHash(hashToken(rawToken))
                .orElseThrow(() -> new BadRequestException("Invalid or expired verification link"));
        if (user.getEmailVerificationExpiresAt() == null
                || !user.getEmailVerificationExpiresAt().isAfter(Instant.now())) {
            throw new BadRequestException("Invalid or expired verification link");
        }

        user.setEmailVerified(true);
        user.setEmailVerificationTokenHash(null);
        user.setEmailVerificationExpiresAt(null);
        user.setEmailVerificationSentAt(null);
        userRepository.save(user);
    }

    @Transactional
    public void resendVerification(String email) {
        userRepository.findByEmail(normalizeEmail(email))
                .filter(user -> !user.isEmailVerified())
                .filter(user -> user.getEmailVerificationSentAt() == null
                        || !user.getEmailVerificationSentAt()
                        .isAfter(Instant.now().minusSeconds(VERIFICATION_RESEND_COOLDOWN_SECONDS)))
                .ifPresent(this::sendVerificationEmail);
    }

    public AuthResult login(LoginRequest request) {
        String email = normalizeEmail(request.email());
        validatePasswordLength(request.password());

        var authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(email, request.password())
        );
        User user = (User) authentication.getPrincipal();
        return createAuthResult(user, request.rememberMe() == null || request.rememberMe());
    }

    /** Refresh is intentionally not wrapped in an outer transaction so replay revocation commits even on rejection. */
    public AuthResult refresh(String rawRefreshToken) {
        RefreshTokenService.RotationResult rotation = refreshTokenService.rotateRefreshToken(rawRefreshToken);
        return new AuthResult(
                createAuthResponse(rotation.user()),
                rotation.newRawToken(),
                rotation.rememberMe()
        );
    }

    public void logout(String rawRefreshToken) {
        refreshTokenService.revokeToken(rawRefreshToken);
    }

    @Transactional(readOnly = true)
    public CurrentUserResponse currentUser(String email) {
        User user = userRepository.findByEmail(normalizeEmail(email))
                .orElseThrow(() -> new ForbiddenException("The authenticated account is no longer available"));
        return toCurrentUserResponse(user);
    }

    @Transactional
    public void requestPasswordReset(String email) {
        userRepository.findByEmail(normalizeEmail(email))
                .filter(User::isEmailVerified)
                .filter(user -> user.getPasswordResetSentAt() == null
                        || !user.getPasswordResetSentAt()
                        .isAfter(Instant.now().minusSeconds(VERIFICATION_RESEND_COOLDOWN_SECONDS)))
                .ifPresent(this::sendPasswordResetEmail);
    }

    @Transactional
    public void resetPassword(String rawToken, String newPassword) {
        validatePasswordLength(newPassword);
        User user = userRepository.findByPasswordResetTokenHash(hashToken(rawToken))
                .orElseThrow(() -> new BadRequestException("Invalid or expired password reset link"));
        if (user.getPasswordResetExpiresAt() == null
                || !user.getPasswordResetExpiresAt().isAfter(Instant.now())) {
            throw new BadRequestException("Invalid or expired password reset link");
        }

        user.setPasswordHash(passwordEncoder.encode(newPassword));
        user.setPasswordResetTokenHash(null);
        user.setPasswordResetExpiresAt(null);
        user.setPasswordResetSentAt(null);
        userRepository.save(user);
        refreshTokenService.revokeAllForUser(user);
        sendPasswordChangedNotice(user);
    }

    @Transactional
    public void requestProfileChange(String email, UpdateProfileRequest request) {
        User user = userRepository.findByEmail(normalizeEmail(email))
                .orElseThrow(() -> new ForbiddenException("The authenticated account is no longer available"));

        String nextFirstName = request.firstName().trim();
        String nextLastName = request.lastName() != null ? request.lastName().trim() : "";
        boolean nextEmailNotifications = request.emailNotifications() != null
                ? request.emailNotifications()
                : user.isEmailNotificationsEnabled();

        String rawToken = generateVerificationToken();
        user.setPendingFirstName(nextFirstName);
        user.setPendingLastName(nextLastName);
        user.setPendingEmailNotificationsEnabled(nextEmailNotifications);
        user.setProfileChangeTokenHash(hashToken(rawToken));
        user.setProfileChangeExpiresAt(Instant.now().plus(RESET_AND_PROFILE_EXPIRY_MINUTES, ChronoUnit.MINUTES));
        userRepository.save(user);

        String confirmUrl = frontendBaseUrl() + "/settings?profileToken=" + rawToken;
        String html = buildEmailHtml(
                "Confirm your profile changes",
                "Hi " + escapeHtml(user.getFirstName()) + ", we received a request to update your tarsIQ profile to <strong>"
                        + escapeHtml((nextFirstName + " " + nextLastName).trim()) + "</strong>.",
                "Confirm profile changes",
                confirmUrl,
                "This link expires in 30 minutes. If you didn't request this change, you can safely ignore this email."
        );
        dispatchEmailAfterCommit(user.getEmail(), "Confirm your tarsIQ profile changes", html, false);
    }

    @Transactional
    public CurrentUserResponse confirmProfileChange(String rawToken) {
        User user = userRepository.findByProfileChangeTokenHash(hashToken(rawToken))
                .orElseThrow(() -> new BadRequestException("Invalid or expired profile verification link"));
        if (user.getProfileChangeExpiresAt() == null
                || !user.getProfileChangeExpiresAt().isAfter(Instant.now())) {
            throw new BadRequestException("Invalid or expired profile verification link");
        }

        if (user.getPendingFirstName() != null && !user.getPendingFirstName().isBlank()) {
            user.setFirstName(user.getPendingFirstName());
        }
        if (user.getPendingLastName() != null) {
            user.setLastName(user.getPendingLastName());
        }
        if (user.getPendingEmailNotificationsEnabled() != null) {
            user.setEmailNotificationsEnabled(user.getPendingEmailNotificationsEnabled());
        }
        user.setPendingFirstName(null);
        user.setPendingLastName(null);
        user.setPendingEmailNotificationsEnabled(null);
        user.setProfileChangeTokenHash(null);
        user.setProfileChangeExpiresAt(null);
        userRepository.save(user);
        return toCurrentUserResponse(user);
    }

    @Transactional
    public String changePassword(String email, ChangePasswordRequest request) {
        User user = userRepository.findByEmail(normalizeEmail(email))
                .orElseThrow(() -> new ForbiddenException("The authenticated account is no longer available"));
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BadRequestException("Current password is incorrect");
        }
        validatePasswordLength(request.newPassword());

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        refreshTokenService.revokeAllForUser(user);
        String freshRefreshToken = refreshTokenService.createRefreshToken(user, true);
        sendPasswordChangedNotice(user);
        return freshRefreshToken;
    }

    private CurrentUserResponse toCurrentUserResponse(User user) {
        return new CurrentUserResponse(
                user.getId(),
                user.getFirstName(),
                user.getLastName(),
                user.getEmail(),
                user.getRole(),
                user.isEmailNotificationsEnabled()
        );
    }

    private AuthResult createAuthResult(User user, boolean rememberMe) {
        String refreshToken = refreshTokenService.createRefreshToken(user, rememberMe);
        return new AuthResult(createAuthResponse(user), refreshToken, rememberMe);
    }

    private void sendVerificationEmail(User user) {
        String rawToken = generateVerificationToken();
        user.setEmailVerificationTokenHash(hashToken(rawToken));
        Instant sentAt = Instant.now();
        user.setEmailVerificationSentAt(sentAt);
        user.setEmailVerificationExpiresAt(sentAt.plus(VERIFICATION_EXPIRY_HOURS, ChronoUnit.HOURS));
        userRepository.save(user);

        String verificationUrl = frontendBaseUrl() + "/verify-account?token=" + rawToken;
        String html = buildEmailHtml(
                "Verify your tarsIQ account",
                "Welcome to tarsIQ, " + escapeHtml(user.getFirstName()) + "! Confirm your email address to activate your account.",
                "Verify email address",
                verificationUrl,
                "This verification link expires in 24 hours."
        );
        dispatchEmailAfterCommit(user.getEmail(), "Verify your tarsIQ account", html, false);
    }

    private void sendPasswordResetEmail(User user) {
        String rawToken = generateVerificationToken();
        user.setPasswordResetTokenHash(hashToken(rawToken));
        Instant sentAt = Instant.now();
        user.setPasswordResetSentAt(sentAt);
        user.setPasswordResetExpiresAt(sentAt.plus(RESET_AND_PROFILE_EXPIRY_MINUTES, ChronoUnit.MINUTES));
        userRepository.save(user);

        String resetUrl = frontendBaseUrl() + "/reset-password?token=" + rawToken;
        String html = buildEmailHtml(
                "Reset your tarsIQ password",
                "Hi " + escapeHtml(user.getFirstName()) + ", we received a request to reset your password. Click below to choose a new one.",
                "Reset password",
                resetUrl,
                "This link expires in 30 minutes. If you didn't request a password reset, you can safely ignore this email."
        );
        dispatchEmailAfterCommit(user.getEmail(), "Reset your tarsIQ password", html, false);
    }

    private void sendPasswordChangedNotice(User user) {
        String loginUrl = frontendBaseUrl() + "/login";
        String html = buildEmailHtml(
                "Your tarsIQ password was updated",
                "Hi " + escapeHtml(user.getFirstName()) + ", your tarsIQ account password was just changed and previous sessions were signed out.",
                "Sign in to tarsIQ",
                loginUrl,
                "If you did not make this change, reset your password immediately."
        );
        dispatchEmailAfterCommit(user.getEmail(), "Your tarsIQ password was updated", html, true);
    }

    private void dispatchEmailAfterCommit(String to, String subject, String html, boolean swallowErrors) {
        Runnable sendTask = () -> {
            try {
                emailService.sendHtmlEmail(to, subject, html);
            } catch (RuntimeException exception) {
                if (swallowErrors) {
                    log.warn("Best-effort email dispatch failed for '{}': {}", subject, exception.getMessage());
                } else {
                    throw exception;
                }
            }
        };

        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    sendTask.run();
                }
            });
        } else {
            sendTask.run();
        }
    }

    private String frontendBaseUrl() {
        return properties.getAuth().getFrontendBaseUrl().replaceAll("/+$", "");
    }

    private String buildEmailHtml(String heading, String bodyHtml, String ctaLabel, String ctaUrl, String footnote) {
        return """
                <div style="font-family:Inter,Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8fafc;color:#142543;">
                  <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:32px;">
                    <p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#2563eb;">tarsIQ</p>
                    <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#142543;">%s</h1>
                    <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#475569;">%s</p>
                    <p style="margin:0 0 24px;">
                      <a href="%s" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:10px;">%s</a>
                    </p>
                    <p style="margin:0 0 12px;font-size:12px;line-height:1.5;color:#64748b;">Or copy and paste this link into your browser:<br/><a href="%s" style="color:#2563eb;word-break:break-all;">%s</a></p>
                    <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;"/>
                    <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">%s</p>
                  </div>
                </div>
                """.formatted(heading, bodyHtml, ctaUrl, ctaLabel, ctaUrl, ctaUrl, footnote);
    }

    private String escapeHtml(String value) {
        if (value == null) return "";
        return value
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }

    private String generateVerificationToken() {
        byte[] tokenBytes = new byte[VERIFICATION_TOKEN_BYTES];
        SECURE_RANDOM.nextBytes(tokenBytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(tokenBytes);
    }

    private String hashToken(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(rawToken.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 algorithm is unavailable", exception);
        }
    }

    private AuthResponse createAuthResponse(User user) {
        long expiresInSeconds = properties.getJwt().getAccessExpirationMs() / 1000L;
        return new AuthResponse(
                jwtService.generateAccessToken(user),
                "Bearer",
                expiresInSeconds,
                user.getId(),
                user.getFirstName(),
                user.getLastName(),
                user.getEmail(),
                user.getRole()
        );
    }

    private void validatePasswordLength(String password) {
        if (password != null && password.getBytes(StandardCharsets.UTF_8).length > BCRYPT_MAX_PASSWORD_BYTES) {
            throw new BadRequestException("Password must not exceed 72 UTF-8 bytes");
        }
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
