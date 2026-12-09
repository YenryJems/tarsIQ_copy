package edu.citu.tarsiq.common.exception;

/**
 * Thrown when an authenticated user does not have required permissions or roles
 * for the requested operation.
 * Maps to HTTP 403 FORBIDDEN.
 */
public class ForbiddenException extends TarsIQException {

    public ForbiddenException(String message) {
        super(message);
    }

    public ForbiddenException(String message, Throwable cause) {
        super(message, cause);
    }
}
