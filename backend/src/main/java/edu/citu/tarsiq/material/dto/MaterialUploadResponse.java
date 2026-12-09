package edu.citu.tarsiq.material.dto;

import java.time.Instant;

import edu.citu.tarsiq.material.entity.MaterialStatus;

public record MaterialUploadResponse(
        Long id,
        Long roomId,
        String originalFilename,
        String contentType,
        Long fileSize,
        MaterialStatus status,
        int extractedTextLength,
        Instant createdAt
) {}
