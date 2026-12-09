package edu.citu.tarsiq.common.exception;

/**
 * Base unchecked exception for all application-specific errors.
 */
public class TarsIQException extends RuntimeException {

    public TarsIQException(String message) {
        super(message);
    }

    public TarsIQException(String message, Throwable cause) {
        super(message, cause);
    }
}
