package edu.citu.tarsiq.auth.security;

/**
 * Authentication and JWT cookie/header constants.
 */
public final class AuthConstants {

    private AuthConstants() {
    }

    public static final String TOKEN_PREFIX = "Bearer ";
    public static final String AUTH_HEADER = "Authorization";
    public static final String REFRESH_TOKEN_COOKIE_NAME = "refreshToken";
    public static final String ROLE_PREFIX = "ROLE_";
    public static final String AUTH_API_BASE = "/api/auth";
}
