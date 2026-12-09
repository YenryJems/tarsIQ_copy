package edu.citu.tarsiq.material.entity;

/**
 * Lifecycle status of uploaded learning materials and their chunking/embedding pipeline.
 */
public enum MaterialStatus {
    QUEUED,
    PROCESSING,
    COMPLETED,
    FAILED
}
