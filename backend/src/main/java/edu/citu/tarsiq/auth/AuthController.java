package edu.citu.tarsiq.auth;

import edu.citu.tarsiq.auth.dto.AuthResponse;
import edu.citu.tarsiq.auth.dto.ChangePasswordRequest;
import edu.citu.tarsiq.auth.dto.ConfirmProfileChangeRequest;
import edu.citu.tarsiq.auth.dto.CurrentUserResponse;
import edu.citu.tarsiq.auth.dto.ForgotPasswordRequest;
import edu.citu.tarsiq.auth.dto.LoginRequest;
import edu.citu.tarsiq.auth.dto.RegisterRequest;
import edu.citu.tarsiq.auth.dto.ResendVerificationRequest;
import edu.citu.tarsiq.auth.dto.ResetPasswordRequest;
import edu.citu.tarsiq.auth.dto.UpdateProfileRequest;
import edu.citu.tarsiq.auth.dto.VerifyEmailRequest;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.auth.security.AuthConstants;
import edu.citu.tarsiq.auth.security.AuthResult;
import edu.citu.tarsiq.auth.security.RefreshTokenService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping(AuthConstants.AUTH_API_BASE)
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final RefreshTokenService refreshTokenService;

    @PostMapping("/register")
    public ResponseEntity<Void> register(
            @Valid @RequestBody RegisterRequest request) {
        authService.register(request);
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).build();
    }

    @PostMapping("/verify-email")
    public ResponseEntity<Void> verifyEmail(@Valid @RequestBody VerifyEmailRequest request) {
        authService.verifyEmail(request.token());
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @PostMapping("/resend-verification")
    public ResponseEntity<Void> resendVerification(@Valid @RequestBody ResendVerificationRequest request) {
        authService.resendVerification(request.email());
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<Void> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        authService.requestPasswordReset(request.email());
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Void> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        authService.resetPassword(request.token(), request.newPassword());
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @PostMapping("/confirm-profile-change")
    public ResponseEntity<CurrentUserResponse> confirmProfileChange(
            @Valid @RequestBody ConfirmProfileChangeRequest request) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(authService.confirmProfileChange(request.token()));
    }

    @PutMapping("/profile")
    public ResponseEntity<Map<String, String>> updateProfile(
            @AuthenticationPrincipal User user,
            @Valid @RequestBody UpdateProfileRequest request) {
        authService.requestProfileChange(user.getEmail(), request);
        return ResponseEntity.accepted()
                .cacheControl(CacheControl.noStore())
                .body(Map.of("message", "Check your email to confirm your profile changes."));
    }

    @PatchMapping("/profile")
    public ResponseEntity<Map<String, String>> patchProfile(
            @AuthenticationPrincipal User user,
            @Valid @RequestBody UpdateProfileRequest request) {
        return updateProfile(user, request);
    }

    @PostMapping("/change-password")
    public ResponseEntity<Void> changePassword(
            @AuthenticationPrincipal User user,
            @Valid @RequestBody ChangePasswordRequest request) {
        String freshRefreshToken = authService.changePassword(user.getEmail(), request);
        return ResponseEntity.noContent()
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE, refreshTokenService.createRefreshTokenCookie(freshRefreshToken, true).toString())
                .build();
    }

    @PatchMapping("/password")
    public ResponseEntity<Void> patchPassword(
            @AuthenticationPrincipal User user,
            @Valid @RequestBody ChangePasswordRequest request) {
        return changePassword(user, request);
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(
            @Valid @RequestBody LoginRequest request) {
        return withRefreshCookie(authService.login(request), HttpStatus.OK);
    }

    @PostMapping("/refresh")
    public ResponseEntity<AuthResponse> refresh(
            @CookieValue(name = RefreshTokenService.REFRESH_TOKEN_COOKIE_NAME, required = false) String refreshToken) {
        return withRefreshCookie(authService.refresh(refreshToken), HttpStatus.OK);
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            @CookieValue(name = RefreshTokenService.REFRESH_TOKEN_COOKIE_NAME, required = false) String refreshToken) {
        authService.logout(refreshToken);
        return ResponseEntity.noContent()
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE, refreshTokenService.createCleanRefreshTokenCookie().toString())
                .build();
    }

    @GetMapping("/me")
    public ResponseEntity<CurrentUserResponse> currentUser(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(authService.currentUser(user.getEmail()));
    }

    private ResponseEntity<AuthResponse> withRefreshCookie(AuthResult result, HttpStatus status) {
        return ResponseEntity.status(status)
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE, refreshTokenService.createRefreshTokenCookie(
                        result.refreshToken(),
                        result.rememberMe()
                ).toString())
                .body(result.response());
    }
}
