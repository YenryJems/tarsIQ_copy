package edu.citu.tarsiq.quiz;

import edu.citu.tarsiq.material.entity.Material;
import edu.citu.tarsiq.quiz.dto.QuestionResponse;
import edu.citu.tarsiq.quiz.dto.QuizDetailResponse;
import edu.citu.tarsiq.quiz.dto.QuizSummaryResponse;
import edu.citu.tarsiq.quiz.dto.ReferenceMaterialSummary;
import edu.citu.tarsiq.quiz.entity.GroundingMode;
import edu.citu.tarsiq.quiz.entity.QuestionType;
import edu.citu.tarsiq.quiz.entity.Quiz;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class QuizMapper {

    public QuizSummaryResponse toSummary(Quiz quiz) {
        GroundingMode groundingMode = quiz.resolvedGroundingMode();
        List<Material> refMaterials = quiz.resolvedReferenceMaterials();
        List<ReferenceMaterialSummary> refSummaries = refMaterials.stream()
                .map(m -> new ReferenceMaterialSummary(m.getId(), m.getOriginalFilename()))
                .toList();
        Long materialId = refMaterials.isEmpty() ? null : refMaterials.get(0).getId();
        String materialFilename = formatMaterialLabel(groundingMode, refMaterials);

        return new QuizSummaryResponse(
                quiz.getId(),
                quiz.getRoom().getId(),
                quiz.getRoom().getTitle(),
                materialId,
                materialFilename,
                groundingMode,
                refSummaries,
                quiz.getTitle(),
                quiz.getDescription(),
                quiz.getDifficulty(),
                quiz.getTimeLimitMinutes(),
                quiz.isPublished(),
                quiz.isAllowRetake(),
                quiz.getDeadlineAt(),
                quiz.getQuestions().size(),
                quiz.getCreatedAt()
        );
    }

    public QuizDetailResponse toDetail(Quiz quiz, boolean includeAnswers) {
        List<QuestionResponse> questions = quiz.getQuestions().stream()
                .map(q -> {
                    QuestionType type = q.resolvedQuestionType();
                    String correctOption = (includeAnswers && type == QuestionType.MULTIPLE_CHOICE)
                            ? q.getCorrectOption()
                            : null;
                    List<String> acceptedAnswers = (includeAnswers && type == QuestionType.IDENTIFICATION)
                            ? QuestionAnswerCodec.decodeAcceptedAnswers(q.getCorrectAnswer())
                            : null;
                    String referenceAnswer = (includeAnswers && type == QuestionType.ESSAY)
                            ? q.getCorrectAnswer()
                            : null;

                    return new QuestionResponse(
                            q.getId(),
                            q.getQuestionOrder(),
                            type,
                            q.getQuestionText(),
                            q.getOptionA(),
                            q.getOptionB(),
                            q.getOptionC(),
                            q.getOptionD(),
                            correctOption,
                            acceptedAnswers,
                            type == QuestionType.IDENTIFICATION && q.isCaseSensitive(),
                            referenceAnswer,
                            includeAnswers ? q.getExplanation() : null,
                            q.getDifficulty(),
                            includeAnswers ? q.getExpectedTimeSeconds() : null,
                            q.resolvedGroundingStatus(),
                            includeAnswers ? q.getGroundingNote() : null
                    );
                })
                .toList();

        GroundingMode groundingMode = quiz.resolvedGroundingMode();
        List<Material> refMaterials = quiz.resolvedReferenceMaterials();
        List<ReferenceMaterialSummary> refSummaries = refMaterials.stream()
                .map(m -> new ReferenceMaterialSummary(m.getId(), m.getOriginalFilename()))
                .toList();
        Long materialId = refMaterials.isEmpty() ? null : refMaterials.get(0).getId();
        String materialFilename = formatMaterialLabel(groundingMode, refMaterials);

        return new QuizDetailResponse(
                quiz.getId(),
                quiz.getRoom().getId(),
                quiz.getRoom().getTitle(),
                materialId,
                materialFilename,
                groundingMode,
                refSummaries,
                quiz.getTitle(),
                quiz.getDescription(),
                quiz.getDifficulty(),
                quiz.getTimeLimitMinutes(),
                quiz.isPublished(),
                quiz.isAllowRetake(),
                quiz.getDeadlineAt(),
                quiz.getGroundingCheckedAt(),
                quiz.getCreatedAt(),
                questions
        );
    }

    private static String formatMaterialLabel(GroundingMode mode, List<Material> refs) {
        if (mode == GroundingMode.UNGROUNDED || refs.isEmpty()) {
            return "Not grounded in room materials";
        }
        if (refs.size() == 1) {
            return refs.get(0).getOriginalFilename();
        }
        return refs.get(0).getOriginalFilename() + " (+" + (refs.size() - 1) + " more)";
    }
}
