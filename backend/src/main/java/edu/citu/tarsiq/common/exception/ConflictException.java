package edu.citu.tarsiq.common.exception;

/**
 * Thrown when an operation conflicts with the current state of a resource
 * (e.g., duplicate email, duplicate enrollment, conflicting concurrent edit).
 * Maps to HTTP 409 CONFLICT.
 */
public class ConflictException extends TarsIQException {

    public ConflictException(String message) {
        super(message);
    }

    public ConflictException(String message, Throwable cause) {
        super(message, cause);
    }
}
