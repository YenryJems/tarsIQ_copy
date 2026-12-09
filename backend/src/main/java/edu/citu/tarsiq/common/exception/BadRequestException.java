package edu.citu.tarsiq.common.exception;

/**
 * Thrown when client input fails business rules or contains invalid arguments.
 * Maps to HTTP 400 BAD_REQUEST.
 */
public class BadRequestException extends TarsIQException {

    public BadRequestException(String message) {
        super(message);
    }

    public BadRequestException(String message, Throwable cause) {
        super(message, cause);
    }
}
