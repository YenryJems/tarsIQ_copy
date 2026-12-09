package edu.citu.tarsiq.quiz.dto;

import edu.citu.tarsiq.quiz.QuizAiGenerator;
import edu.citu.tarsiq.quiz.entity.QuestionType;

import java.util.List;

public record DraftQuestionsResponse(
        String suggestedTitle,
        String suggestedDescription,
        QuestionType questionType,
        Long materialId,
        String materialFilename,
        List<Long> materialIds,
        List<String> materialFilenames,
        List<QuizAiGenerator.DraftedQuestionItem> questions
) {}
