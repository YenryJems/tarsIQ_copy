package edu.citu.tarsiq.quiz.dto;

import java.util.List;

import edu.citu.tarsiq.quiz.entity.DifficultyLevel;
import edu.citu.tarsiq.quiz.entity.GroundingStatus;
import edu.citu.tarsiq.quiz.entity.QuestionType;

public record QuestionResponse(
        Long id,
        Integer questionOrder,
        QuestionType questionType,
        String questionText,
        String optionA,
        String optionB,
        String optionC,
        String optionD,
        String correctOption,
        List<String> acceptedAnswers,
        boolean caseSensitive,
        String referenceAnswer,
        String explanation,
        DifficultyLevel difficulty,
        Integer expectedTimeSeconds,
        GroundingStatus groundingStatus,
        String groundingNote
) {}
