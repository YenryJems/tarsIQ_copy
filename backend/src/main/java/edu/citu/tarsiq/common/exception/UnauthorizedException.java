package edu.citu.tarsiq.common.exception;

/**
 * Thrown when an unauthenticated client attempts an operation requiring authentication,
 * or provides invalid/expired credentials.
 * Maps to HTTP 401 UNAUTHORIZED.
 */
public class UnauthorizedException extends TarsIQException {

    public UnauthorizedException(String message) {
        super(message);
    }

    public UnauthorizedException(String message, Throwable cause) {
        super(message, cause);
    }
}
