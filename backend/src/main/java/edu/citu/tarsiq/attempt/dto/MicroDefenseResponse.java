package edu.citu.tarsiq.attempt.dto;

import java.time.Instant;

public record MicroDefenseResponse(
        Long id,
        Long attemptAnswerId,
        Long questionId,
        String questionText,
        String reflectionPrompt,
        int expectedTimeSeconds,
        String reflectionText,
        Integer timeTakenSeconds,
        boolean aiFlaggedImplausible,
        String aiAnalysis,
        Instant submittedAt
) {}
