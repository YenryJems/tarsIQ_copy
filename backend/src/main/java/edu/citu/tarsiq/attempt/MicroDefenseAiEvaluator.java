package edu.citu.tarsiq.attempt;

import edu.citu.tarsiq.ai.OpenAiChatClient;
import edu.citu.tarsiq.quiz.entity.Question;
import edu.citu.tarsiq.quiz.entity.QuestionType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;

@Service
@RequiredArgsConstructor
@Slf4j
public class MicroDefenseAiEvaluator {

    private final OpenAiChatClient chatClient;

    public String generatePrompt(Question question, String submittedAnswer) {
        QuestionType type = question.resolvedQuestionType();
        if (type == QuestionType.IDENTIFICATION) {
            return "In your own words, explain the core concept behind: \"%s\" and how you arrived at your answer."
                    .formatted(question.getQuestionText());
        }
        if (type == QuestionType.ESSAY) {
            return "Briefly summarize the key reasoning behind your response to: \"%s\" in your own words."
                    .formatted(question.getQuestionText());
        }
        return "In your own words, explain the core concept behind: \"%s\" and justify why you selected option %s."
                .formatted(question.getQuestionText(), submittedAnswer != null ? submittedAnswer : "(none)");
    }

    public MicroDefenseEvaluation analyzeReflection(
            Question question,
            String submittedAnswer,
            String reflectionPrompt,
            String reflectionText,
            int timeTakenSeconds,
            int expectedTimeSeconds
    ) {
        String trimmedReflection = reflectionText == null ? "" : reflectionText.trim();
        int wordCount = trimmedReflection.isEmpty() ? 0 : trimmedReflection.split("\\s+").length;
        double wordsPerMinute = timeTakenSeconds > 0 ? (wordCount * 60.0) / timeTakenSeconds : 0.0;

        boolean impossibleTypingSpeed = (timeTakenSeconds <= 35 && wordCount >= 35) || wordsPerMinute > 130.0;

        if (!chatClient.isConfigured()) {
            if (impossibleTypingSpeed) {
                return new MicroDefenseEvaluation(
                        true,
                        "Flagged by AI Micro-Defense: Submitted a %d-word conceptual reflection in %ds (%.0f WPM) vs %ds expected human composition time."
                                .formatted(wordCount, timeTakenSeconds, wordsPerMinute, expectedTimeSeconds)
                );
            }
            return new MicroDefenseEvaluation(
                    wordCount < 8,
                    wordCount < 8
                            ? "Response is too brief (%d words in %ds) to verify conceptual understanding."
                                    .formatted(wordCount, timeTakenSeconds)
                            : "Completed %d-word reasoning check-in in %ds (expected ~%ds). Ready for Proctor verification."
                                    .formatted(wordCount, timeTakenSeconds, expectedTimeSeconds)
            );
        }

        try {
            String systemPrompt = """
                    You are an AI Micro-Defense academic integrity evaluator assisting a human Proctor.
                    Evaluate whether a test taker's ungraded conceptual follow-up reflection demonstrates genuine understanding AND whether their completion time is humanly plausible.
                    Note: A normal human typically needs 120-180 seconds (2-3 minutes) to think through and type a detailed multi-sentence conceptual explanation. If a long, polished explanation was submitted in <= 35 seconds (or > 120 WPM), flag it as implausible.
                    Return ONLY valid JSON matching:
                    {
                      "flaggedImplausible": true,
                      "analysis": "2-sentence summary for the Proctor explaining conceptual accuracy and time/typing plausibility."
                    }
                    """;

            String expectedReference = question.resolvedQuestionType() == QuestionType.MULTIPLE_CHOICE
                    ? String.valueOf(question.getCorrectOption())
                    : (question.getCorrectAnswer() != null ? question.getCorrectAnswer() : "(proctor-graded)");

            String userPrompt = """
                    Original Question (%s): %s
                    Expected Reference: %s (Test Taker submitted: %s)
                    Reference Explanation: %s
                    Concept Reflection Prompt: %s
                    Expected Human Composition Time: %d seconds
                    Actual Time Taken: %d seconds (%d words, %.0f WPM)
                    Test Taker's Reflection:
                    %s
                    """.formatted(
                    question.resolvedQuestionType(),
                    question.getQuestionText(),
                    expectedReference,
                    submittedAnswer != null ? submittedAnswer : "(none)",
                    question.getExplanation(),
                    reflectionPrompt,
                    expectedTimeSeconds,
                    timeTakenSeconds,
                    wordCount,
                    wordsPerMinute,
                    trimmedReflection
            );

            JsonNode node = chatClient.parseJson(chatClient.completeJson(systemPrompt, userPrompt));
            boolean aiFlagged = impossibleTypingSpeed || node.path("flaggedImplausible").asBoolean(false);
            String analysis = node.path("analysis").asText("").trim();
            if (analysis.isBlank()) {
                analysis = "Submitted %d words in %ds (expected ~%ds).".formatted(wordCount, timeTakenSeconds, expectedTimeSeconds);
            }
            return new MicroDefenseEvaluation(aiFlagged, analysis);
        } catch (Exception ex) {
            log.warn("Fallback Micro-Defense evaluation due to AI error: {}", ex.getMessage());
            return new MicroDefenseEvaluation(
                    impossibleTypingSpeed,
                    impossibleTypingSpeed
                            ? "Flagged: %d-word detailed reflection submitted in %ds (%.0f WPM) vs %ds expected."
                                    .formatted(wordCount, timeTakenSeconds, wordsPerMinute, expectedTimeSeconds)
                            : "Submitted %d words in %ds (expected ~%ds). Awaiting Proctor review."
                                    .formatted(wordCount, timeTakenSeconds, expectedTimeSeconds)
            );
        }
    }

    public record MicroDefenseEvaluation(boolean flaggedImplausible, String analysis) {}
}
