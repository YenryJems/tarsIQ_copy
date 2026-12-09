package edu.citu.tarsiq.quiz.dto;

import java.time.Instant;
import java.util.List;

import edu.citu.tarsiq.quiz.entity.DifficultyLevel;
import edu.citu.tarsiq.quiz.entity.GroundingMode;

public record QuizDetailResponse(
        Long id,
        Long roomId,
        String roomTitle,
        Long materialId,
        String materialFilename,
        GroundingMode groundingMode,
        List<ReferenceMaterialSummary> referenceMaterials,
        String title,
        String description,
        DifficultyLevel difficulty,
        Integer timeLimitMinutes,
        boolean published,
        boolean allowRetake,
        Instant deadlineAt,
        Instant groundingCheckedAt,
        Instant createdAt,
        List<QuestionResponse> questions
) {}
