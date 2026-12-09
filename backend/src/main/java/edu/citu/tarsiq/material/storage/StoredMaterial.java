package edu.citu.tarsiq.material.storage;

import java.time.Instant;

public record StoredMaterial(
        String storageKey,
        String originalFilename,
        String contentType,
        long size,
        Instant storedAt
) {}
