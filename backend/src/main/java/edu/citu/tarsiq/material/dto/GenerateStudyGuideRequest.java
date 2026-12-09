package edu.citu.tarsiq.material.dto;

import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.Locale;

public record GenerateStudyGuideRequest(
        List<Long> materialIds,
        @Size(max = 200, message = "Focus topic must be at most 200 characters")
        String focusTopic,
        String style
) {
    public String resolvedStyle() {
        if (style == null || style.isBlank()) {
            return "EXAM_PREP";
        }
        String normalized = style.trim().toUpperCase(Locale.ROOT);
        return switch (normalized) {
            case "CONCISE", "DETAILED", "EXAM_PREP" -> normalized;
            default -> "EXAM_PREP";
        };
    }

    public String resolvedFocusTopic() {
        if (focusTopic == null || focusTopic.isBlank()) {
            return null;
        }
        return focusTopic.trim();
    }
}
