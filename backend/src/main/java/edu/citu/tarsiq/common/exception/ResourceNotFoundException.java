package edu.citu.tarsiq.common.exception;

/**
 * Thrown when a requested domain entity or resource does not exist.
 * Maps to HTTP 404 NOT_FOUND.
 */
public class ResourceNotFoundException extends TarsIQException {

    public ResourceNotFoundException(String message) {
        super(message);
    }

    public ResourceNotFoundException(String resourceName, String fieldName, Object fieldValue) {
        super(String.format("%s not found with %s: '%s'", resourceName, fieldName, fieldValue));
    }
}
