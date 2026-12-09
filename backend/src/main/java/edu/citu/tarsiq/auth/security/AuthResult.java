package edu.citu.tarsiq.auth.security;

import edu.citu.tarsiq.auth.dto.AuthResponse;

/** Internal result used to set the refresh token as an HttpOnly cookie. */
public record AuthResult(AuthResponse response, String refreshToken, boolean rememberMe) {}
