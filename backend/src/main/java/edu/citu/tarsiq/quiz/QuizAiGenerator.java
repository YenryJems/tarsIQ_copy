package edu.citu.tarsiq.quiz;

import edu.citu.tarsiq.ai.OpenAiChatClient;
import edu.citu.tarsiq.common.exception.BadRequestException;
import edu.citu.tarsiq.quiz.entity.DifficultyLevel;
import edu.citu.tarsiq.quiz.entity.QuestionType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Slf4j
public class QuizAiGenerator {

    private static final int MAX_SOURCE_CHARS = 40_000;
    private static final Set<String> VALID_OPTIONS = Set.of("A", "B", "C", "D");

    private final OpenAiChatClient chatClient;

    public GeneratedQuizDraft generateQuiz(
            String materialTitle,
            String sourceText,
            int questionCount,
            DifficultyLevel difficulty
    ) {
        return generateQuiz(materialTitle, sourceText, List.of(), questionCount, difficulty);
    }

    public GeneratedQuizDraft generateQuiz(
            String materialTitle,
            String sourceText,
            List<OpenAiChatClient.MediaAttachment> attachments,
            int questionCount,
            DifficultyLevel difficulty
    ) {
        if (!chatClient.isConfigured()) {
            throw new BadRequestException(
                    "AI API key is not configured. Set OPENAI_API_KEY in backend/.env to generate quizzes."
            );
        }

        List<OpenAiChatClient.MediaAttachment> safeAttachments = attachments != null ? attachments : List.of();
        String safeSource = sourceText != null ? sourceText : "";
        String trimmedSource = safeSource.length() > MAX_SOURCE_CHARS
                ? safeSource.substring(0, MAX_SOURCE_CHARS)
                : safeSource;

        String systemPrompt = """
                You are an expert university instructor creating multiple-choice assessments strictly from the provided study material (including any attached PDF pages, slides, diagrams, or images) with zero hallucinations.
                Return ONLY valid JSON with no markdown fences or extra commentary, matching this exact schema:
                {
                  "title": "Concise quiz title",
                  "description": "1-2 sentence summary of what this quiz covers",
                  "questions": [
                    {
                      "questionText": "Clear, unambiguous question grounded strictly in the material",
                      "optionA": "First option",
                      "optionB": "Second option",
                      "optionC": "Third option",
                      "optionD": "Fourth option",
                      "correctOption": "A",
                      "explanation": "Brief explanation referencing the study material",
                      "difficulty": "EASY",
                      "expectedTimeSeconds": 30
                    }
                  ]
                }
                Rules:
                - correctOption MUST be one of "A", "B", "C", or "D".
                - difficulty MUST be one of "EASY", "MEDIUM", or "HARD".
                - expectedTimeSeconds is the realistic average number of seconds a student needs to read and answer the question honestly (typically 20-60).
                - Every question must be answerable solely from the provided material.
                """;

        String userPrompt = trimmedSource.isBlank()
                ? """
                  Create a %d-question multiple-choice quiz at %s difficulty based directly on the attached file (%s), including all text, slides, charts, and diagrams visible inside it.
                  """.formatted(questionCount, difficulty.name(), materialTitle)
                : """
                  Create a %d-question multiple-choice quiz at %s difficulty based on the following material (%s)%s.

                  STUDY MATERIAL TEXT:
                  %s
                  """.formatted(
                        questionCount,
                        difficulty.name(),
                        materialTitle,
                        safeAttachments.isEmpty() ? "" : " and the attached original file (including any diagrams, charts, or visual slides)",
                        trimmedSource
                );

        String rawContent = safeAttachments.isEmpty()
                ? chatClient.completeJson(systemPrompt, userPrompt)
                : chatClient.completeJsonWithAttachments(systemPrompt, userPrompt, safeAttachments);
        return parseGeneratedQuiz(rawContent, materialTitle, difficulty);
    }

    public DraftedQuestionsResult generateTypedQuestions(
            String materialLabel,
            String sourceText,
            List<OpenAiChatClient.MediaAttachment> attachments,
            QuestionType questionType,
            int questionCount,
            DifficultyLevel difficulty
    ) {
        QuestionType resolvedType = questionType != null ? questionType : QuestionType.MULTIPLE_CHOICE;
        if (resolvedType == QuestionType.MULTIPLE_CHOICE) {
            GeneratedQuizDraft mcqDraft = generateQuiz(materialLabel, sourceText, attachments, questionCount, difficulty);
            List<DraftedQuestionItem> items = mcqDraft.questions().stream()
                    .map(q -> new DraftedQuestionItem(
                            QuestionType.MULTIPLE_CHOICE,
                            q.questionText(),
                            q.optionA(),
                            q.optionB(),
                            q.optionC(),
                            q.optionD(),
                            q.correctOption(),
                            null,
                            false,
                            null,
                            q.explanation(),
                            q.difficulty(),
                            q.expectedTimeSeconds()
                    ))
                    .toList();
            return new DraftedQuestionsResult(mcqDraft.title(), mcqDraft.description(), items);
        }

        if (!chatClient.isConfigured()) {
            throw new BadRequestException(
                    "AI API key is not configured. Set OPENAI_API_KEY in backend/.env to generate questions."
            );
        }

        List<OpenAiChatClient.MediaAttachment> safeAttachments = attachments != null ? attachments : List.of();
        String safeSource = sourceText != null ? sourceText : "";
        String trimmedSource = safeSource.length() > MAX_SOURCE_CHARS
                ? safeSource.substring(0, MAX_SOURCE_CHARS)
                : safeSource;

        String systemPrompt = resolvedType == QuestionType.IDENTIFICATION
                ? """
                  You are an expert university instructor creating short-answer Identification questions strictly grounded in the provided study material(s) (including any attached PDF pages, slides, or images).
                  Return ONLY valid JSON with no markdown fences, matching this exact schema:
                  {
                    "title": "Concise exam title",
                    "description": "1-2 sentence summary",
                    "questions": [
                      {
                        "questionText": "Clear prompt expecting a concise term, name, or acronym",
                        "acceptedAnswers": ["Primary answer", "Valid synonym or full form"],
                        "caseSensitive": false,
                        "explanation": "Brief explanation referencing the study material",
                        "difficulty": "MEDIUM",
                        "expectedTimeSeconds": 30
                      }
                    ]
                  }
                  Rules:
                  - Every question must include 1 to 3 concise acceptedAnswers.
                  - Every question must be answerable solely from the provided material(s).
                  """
                : """
                  You are an expert university instructor creating open-ended Essay questions strictly grounded in the provided study material(s) (including any attached PDF pages, slides, or images).
                  Return ONLY valid JSON with no markdown fences, matching this exact schema:
                  {
                    "title": "Concise exam title",
                    "description": "1-2 sentence summary",
                    "questions": [
                      {
                        "questionText": "Thoughtful conceptual essay prompt requiring explanation or synthesis",
                        "referenceAnswer": "Proctor grading rubric listing 2-4 key points a strong answer must cover",
                        "explanation": "Optional context referencing the material",
                        "difficulty": "MEDIUM",
                        "expectedTimeSeconds": 120
                      }
                    ]
                  }
                  Rules:
                  - Every essay question MUST include a clear grading rubric in referenceAnswer.
                  - Every question must be grounded strictly in the provided material(s).
                  """;

        String typeName = resolvedType == QuestionType.IDENTIFICATION ? "Identification" : "Essay";
        String userPrompt = trimmedSource.isBlank()
                ? """
                  Create %d %s question(s) at %s difficulty directly from the attached file(s) (%s), including all slides, charts, and diagrams.
                  """.formatted(questionCount, typeName, difficulty.name(), materialLabel)
                : """
                  Create %d %s question(s) at %s difficulty based on the following study material(s) (%s)%s.

                  STUDY MATERIAL TEXT:
                  %s
                  """.formatted(
                        questionCount,
                        typeName,
                        difficulty.name(),
                        materialLabel,
                        safeAttachments.isEmpty() ? "" : " and the attached original file(s)",
                        trimmedSource
                );

        String rawContent = safeAttachments.isEmpty()
                ? chatClient.completeJson(systemPrompt, userPrompt)
                : chatClient.completeJsonWithAttachments(systemPrompt, userPrompt, safeAttachments);

        JsonNode root = chatClient.parseJson(rawContent);
        String title = root.path("title").asText("").trim();
        if (title.isBlank()) title = "Exam: " + materialLabel;
        String description = root.path("description").asText("").trim();
        if (description.isBlank()) description = "AI-generated " + typeName + " questions from " + materialLabel;

        JsonNode questionsNode = root.path("questions");
        if (!questionsNode.isArray() || questionsNode.isEmpty()) {
            throw new BadRequestException("AI provider returned no questions. Please try generating again.");
        }

        List<DraftedQuestionItem> items = new ArrayList<>();
        for (JsonNode node : questionsNode) {
            String qText = node.path("questionText").asText("").trim();
            if (qText.isBlank()) continue;
            String explanation = node.path("explanation").asText("").trim();
            DifficultyLevel qDiff = parseDifficulty(node.path("difficulty").asText(""), difficulty);

            if (resolvedType == QuestionType.IDENTIFICATION) {
                List<String> accepted = new ArrayList<>();
                JsonNode accNode = node.path("acceptedAnswers");
                if (accNode.isArray()) {
                    for (JsonNode a : accNode) {
                        String val = a.asText("").trim();
                        if (!val.isBlank()) accepted.add(val);
                    }
                }
                if (accepted.isEmpty()) {
                    String single = node.path("correctAnswer").asText("").trim();
                    if (!single.isBlank()) accepted.add(single);
                }
                if (accepted.isEmpty()) continue;

                int expectedSec = node.path("expectedTimeSeconds").asInt(defaultExpectedSeconds(qDiff));
                expectedSec = Math.max(10, Math.min(300, expectedSec));
                items.add(new DraftedQuestionItem(
                        QuestionType.IDENTIFICATION,
                        qText,
                        null, null, null, null, null,
                        accepted,
                        node.path("caseSensitive").asBoolean(false),
                        null,
                        explanation.isBlank() ? null : explanation,
                        qDiff,
                        expectedSec
                ));
            } else {
                String rubric = node.path("referenceAnswer").asText("").trim();
                int expectedSec = node.path("expectedTimeSeconds").asInt(120);
                expectedSec = Math.max(30, Math.min(600, expectedSec));
                items.add(new DraftedQuestionItem(
                        QuestionType.ESSAY,
                        qText,
                        null, null, null, null, null,
                        null,
                        false,
                        rubric.isBlank() ? "Evaluate conceptual accuracy and alignment with room materials." : rubric,
                        explanation.isBlank() ? null : explanation,
                        qDiff,
                        expectedSec
                ));
            }
        }

        if (items.isEmpty()) {
            throw new BadRequestException("AI provider returned no valid " + typeName + " questions. Please try again.");
        }

        return new DraftedQuestionsResult(title, description, items);
    }

    public record DraftedQuestionsResult(
            String suggestedTitle,
            String suggestedDescription,
            List<DraftedQuestionItem> questions
    ) {}

    public record DraftedQuestionItem(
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
            int expectedTimeSeconds
    ) {}

    public GeneratedQuizDraft parseGeneratedQuiz(
            String rawContent,
            String fallbackTitle,
            DifficultyLevel defaultDifficulty
    ) {
        JsonNode root = chatClient.parseJson(rawContent);

        String title = root.path("title").asText("").trim();
        if (title.isBlank()) {
            title = "Quiz: " + fallbackTitle;
        }
        String description = root.path("description").asText("").trim();

        JsonNode questionsNode = root.path("questions");
        if (!questionsNode.isArray() || questionsNode.isEmpty()) {
            throw new BadRequestException("AI response did not include any quiz questions. Please try generating again.");
        }

        List<GeneratedQuestionDraft> questions = new ArrayList<>();
        for (JsonNode qNode : questionsNode) {
            String questionText = qNode.path("questionText").asText("").trim();
            String optionA = qNode.path("optionA").asText("").trim();
            String optionB = qNode.path("optionB").asText("").trim();
            String optionC = qNode.path("optionC").asText("").trim();
            String optionD = qNode.path("optionD").asText("").trim();
            String correctOption = normalizeCorrectOption(
                    qNode.path("correctOption").asText(""),
                    optionA,
                    optionB,
                    optionC,
                    optionD
            );
            String explanation = qNode.path("explanation").asText("").trim();
            DifficultyLevel difficulty = parseDifficulty(qNode.path("difficulty").asText(""), defaultDifficulty);
            int expectedTimeSeconds = qNode.path("expectedTimeSeconds").asInt(defaultExpectedSeconds(difficulty));
            if (expectedTimeSeconds < 10) {
                expectedTimeSeconds = defaultExpectedSeconds(difficulty);
            }

            if (questionText.isBlank() || optionA.isBlank() || optionB.isBlank()
                    || optionC.isBlank() || optionD.isBlank() || !VALID_OPTIONS.contains(correctOption)) {
                log.warn("Skipping malformed generated question from AI response: {}", qNode);
                continue;
            }

            questions.add(new GeneratedQuestionDraft(
                    questionText,
                    optionA,
                    optionB,
                    optionC,
                    optionD,
                    correctOption,
                    explanation,
                    difficulty,
                    expectedTimeSeconds
            ));
        }

        if (questions.isEmpty()) {
            throw new BadRequestException("AI response contained no valid multiple-choice questions. Please try generating again.");
        }

        return new GeneratedQuizDraft(title, description, questions);
    }

    private static String normalizeCorrectOption(
            String rawCorrectOption,
            String optionA,
            String optionB,
            String optionC,
            String optionD
    ) {
        if (rawCorrectOption == null || rawCorrectOption.isBlank()) {
            return "";
        }
        String trimmed = rawCorrectOption.trim();
        String upper = trimmed.toUpperCase(Locale.ROOT);
        if (VALID_OPTIONS.contains(upper)) {
            return upper;
        }
        if (upper.startsWith("OPTION ") && upper.length() == 8) {
            String letter = upper.substring(7);
            if (VALID_OPTIONS.contains(letter)) {
                return letter;
            }
        }
        if (upper.length() >= 2 && VALID_OPTIONS.contains(upper.substring(0, 1))
                && (upper.charAt(1) == '.' || upper.charAt(1) == ')' || upper.charAt(1) == ':')) {
            return upper.substring(0, 1);
        }
        if (trimmed.equalsIgnoreCase(optionA)) return "A";
        if (trimmed.equalsIgnoreCase(optionB)) return "B";
        if (trimmed.equalsIgnoreCase(optionC)) return "C";
        if (trimmed.equalsIgnoreCase(optionD)) return "D";
        return upper;
    }

    public static int defaultExpectedSeconds(DifficultyLevel difficulty) {
        if (difficulty == null) return 35;
        return switch (difficulty) {
            case EASY -> 20;
            case MEDIUM -> 35;
            case HARD -> 50;
        };
    }

    private static DifficultyLevel parseDifficulty(String raw, DifficultyLevel fallback) {
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        try {
            return DifficultyLevel.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ignored) {
            return fallback;
        }
    }

    public record GeneratedQuizDraft(
            String title,
            String description,
            List<GeneratedQuestionDraft> questions
    ) {}

    public record GeneratedQuestionDraft(
            String questionText,
            String optionA,
            String optionB,
            String optionC,
            String optionD,
            String correctOption,
            String explanation,
            DifficultyLevel difficulty,
            int expectedTimeSeconds
    ) {}
}
