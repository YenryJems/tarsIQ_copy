package edu.citu.tarsiq.auth;

import edu.citu.tarsiq.auth.dto.AuthResponse;
import edu.citu.tarsiq.auth.dto.ChangePasswordRequest;
import edu.citu.tarsiq.auth.dto.LoginRequest;
import edu.citu.tarsiq.auth.entity.Role;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.auth.security.AuthResult;
import edu.citu.tarsiq.auth.security.RefreshTokenService;
import edu.citu.tarsiq.common.exception.GlobalExceptionHandler;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;

import java.time.Duration;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class AuthControllerWebMvcTest {

    @Mock
    private AuthService authService;

    @Mock
    private RefreshTokenService refreshTokenService;

    private MockMvc mockMvc;
    private User authenticatedUser;

    @BeforeEach
    void setUp() {
        authenticatedUser = User.builder()
                .id(1L)
                .firstName("Alex")
                .lastName("Rivera")
                .email("alex@tarsiq.edu")
                .role(Role.USER)
                .build();

        mockMvc = MockMvcBuilders
                .standaloneSetup(new AuthController(authService, refreshTokenService))
                .setControllerAdvice(new GlobalExceptionHandler())
                .setCustomArgumentResolvers(new HandlerMethodArgumentResolver() {
                    @Override
                    public boolean supportsParameter(MethodParameter parameter) {
                        return parameter.hasParameterAnnotation(AuthenticationPrincipal.class);
                    }

                    @Override
                    public Object resolveArgument(
                            MethodParameter parameter,
                            ModelAndViewContainer mavContainer,
                            NativeWebRequest webRequest,
                            WebDataBinderFactory binderFactory
                    ) {
                        return authenticatedUser;
                    }
                })
                .build();
    }

    @Test
    @DisplayName("POST /api/auth/login returns 200 with accessToken, no-store, and HttpOnly refresh cookie")
    void loginSetsRefreshCookieAndReturnsAuthResponse() throws Exception {
        AuthResponse body = new AuthResponse("jwt-access", "Bearer", 900000L, 1L, "Alex", "Rivera", "alex@tarsiq.edu", Role.USER);
        when(authService.login(any(LoginRequest.class)))
                .thenReturn(new AuthResult(body, "raw-refresh", true));
        when(refreshTokenService.createRefreshTokenCookie("raw-refresh", true))
                .thenReturn(ResponseCookie.from("tarsiq_refresh_token", "raw-refresh")
                        .httpOnly(true).sameSite("Strict").path("/api/auth").maxAge(Duration.ofDays(7)).build());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"alex@tarsiq.edu\",\"password\":\"Password123!\",\"rememberMe\":true}"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("tarsiq_refresh_token=raw-refresh")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("HttpOnly")))
                .andExpect(jsonPath("$.accessToken").value("jwt-access"))
                .andExpect(jsonPath("$.email").value("alex@tarsiq.edu"));
    }

    @Test
    @DisplayName("POST /api/auth/login rejects blank credentials with 400 via @Valid + GlobalExceptionHandler")
    void loginRejectsInvalidPayloadWith400() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"\",\"password\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));
    }

    @Test
    @DisplayName("POST /api/auth/change-password returns 204 and sets a fresh refresh cookie")
    void changePasswordReturns204WithFreshRefreshCookie() throws Exception {
        when(authService.changePassword(eq("alex@tarsiq.edu"), any(ChangePasswordRequest.class)))
                .thenReturn("fresh-refresh-token");
        when(refreshTokenService.createRefreshTokenCookie("fresh-refresh-token", true))
                .thenReturn(ResponseCookie.from("tarsiq_refresh_token", "fresh-refresh-token")
                        .httpOnly(true).sameSite("Strict").path("/api/auth").maxAge(Duration.ofDays(7)).build());

        mockMvc.perform(post("/api/auth/change-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"OldPass123!\",\"newPassword\":\"NewPass123!\"}"))
                .andExpect(status().isNoContent())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("tarsiq_refresh_token=fresh-refresh-token")));

        verify(authService).changePassword(eq("alex@tarsiq.edu"), any(ChangePasswordRequest.class));
    }

    @Test
    @DisplayName("POST /api/auth/logout returns 204 and clears the refresh cookie")
    void logoutClearsRefreshCookie() throws Exception {
        when(refreshTokenService.createCleanRefreshTokenCookie())
                .thenReturn(ResponseCookie.from("tarsiq_refresh_token", "")
                        .httpOnly(true).sameSite("Strict").path("/api/auth").maxAge(Duration.ZERO).build());

        mockMvc.perform(post("/api/auth/logout"))
                .andExpect(status().isNoContent())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));
    }
}
