package edu.citu.tarsiq.quiz;

import edu.citu.tarsiq.ai.OpenAiChatClient;
import edu.citu.tarsiq.material.entity.Material;
import edu.citu.tarsiq.quiz.entity.GroundingStatus;
import edu.citu.tarsiq.quiz.entity.Question;
import edu.citu.tarsiq.quiz.entity.QuestionType;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Component
@RequiredArgsConstructor
@Slf4j
public class QuizGroundingChecker {

    private static final int MAX_COMBINED_TEXT_CHARS = 24_000;

    private final OpenAiChatClient openAiChatClient;

    public record QuestionGroundingResult(
            GroundingStatus status,
            String note
    ) {}

    public Map<Integer, QuestionGroundingResult> verifyQuestions(
            List<Question> questions,
            List<Material> referenceMaterials,
            List<OpenAiChatClient.MediaAttachment> attachments
    ) {
        Map<Integer, QuestionGroundingResult> results = new HashMap<>();
        if (questions == null || questions.isEmpty()) {
            return results;
        }

        if (referenceMaterials == null || referenceMaterials.isEmpty()) {
            for (int i = 0; i < questions.size(); i++) {
                results.put(i, new QuestionGroundingResult(
                        GroundingStatus.UNGROUNDED,
                        "No reference room materials are attached to this exam."
                ));
            }
            return results;
        }

        if (!openAiChatClient.isConfigured()) {
            log.warn("AI API key not configured; failing closed and marking questions UNGROUNDED.");
            for (int i = 0; i < questions.size(); i++) {
                results.put(i, new QuestionGroundingResult(
                        GroundingStatus.UNGROUNDED,
                        "Grounding check unavailable — configure OPENAI_API_KEY to verify questions against room materials."
                ));
            }
            return results;
        }

        StringBuilder materialTextBuilder = new StringBuilder();
        int budgetPerFile = Math.max(2000, MAX_COMBINED_TEXT_CHARS / Math.max(1, referenceMaterials.size()));
        for (Material mat : referenceMaterials) {
            String text = mat.getExtractedText() != null ? mat.getExtractedText().trim() : "";
            if (!text.isEmpty()) {
                materialTextBuilder.append("--- MATERIAL: ").append(mat.getOriginalFilename()).append(" ---\n");
                if (text.length() > budgetPerFile) {
                    materialTextBuilder.append(text, 0, budgetPerFile).append("\n[...truncated...]\n\n");
                } else {
                    materialTextBuilder.append(text).append("\n\n");
                }
            }
        }

        StringBuilder questionsBlock = new StringBuilder();
        for (int i = 0; i < questions.size(); i++) {
            Question q = questions.get(i);
            QuestionType type = q.resolvedQuestionType();
            questionsBlock.append("[").append(i).append("] (").append(type.name()).append(") ")
                    .append(q.getQuestionText()).append("\n");
            if (type == QuestionType.MULTIPLE_CHOICE) {
                questionsBlock.append("   Options: A=").append(q.getOptionA())
                        .append(" | B=").append(q.getOptionB())
                        .append(" | C=").append(q.getOptionC())
                        .append(" | D=").append(q.getOptionD())
                        .append(" | Correct=").append(q.getCorrectOption()).append("\n");
            } else if (type == QuestionType.IDENTIFICATION) {
                questionsBlock.append("   Accepted answers: ")
                        .append(String.join(", ", QuestionAnswerCodec.decodeAcceptedAnswers(q.getCorrectAnswer())))
                        .append("\n");
            } else {
                questionsBlock.append("   Rubric: ")
                        .append(q.getCorrectAnswer() != null ? q.getCorrectAnswer() : "(open essay)")
                        .append("\n");
            }
        }

        String systemPrompt = """
                You are an academic grounding auditor for tarsIQ.
                Your job is to verify whether each exam question and its answer key are genuinely supported by the provided room study materials (including any attached PDF pages, slides, or images).
                Mark a question GROUNDED if the concept and answer are covered or directly inferable from the room materials.
                Mark a question UNGROUNDED if it tests a topic completely absent from the materials or contradicts them.
                Return ONLY valid JSON matching this exact schema:
                {
                  "results": [
                    {
                      "index": 0,
                      "status": "GROUNDED",
                      "note": "Short 1-sentence reason referencing the material"
                    }
                  ]
                }
                """;

        String materialSection = materialTextBuilder.toString().isBlank()
                ? "Inspect the attached room file(s) directly ("
                        + referenceMaterials.stream().map(Material::getOriginalFilename).reduce((a, b) -> a + ", " + b).orElse("")
                        + ")."
                : materialTextBuilder.toString();

        String userPrompt = """
                Verify grounding for each question below against the room study materials.

                QUESTIONS:
                %s

                ROOM STUDY MATERIALS:
                %s
                """.formatted(questionsBlock, materialSection);

        List<OpenAiChatClient.MediaAttachment> safeAttachments = attachments != null ? attachments : List.of();
        String rawJson = safeAttachments.isEmpty()
                ? openAiChatClient.completeJson(systemPrompt, userPrompt)
                : openAiChatClient.completeJsonWithAttachments(systemPrompt, userPrompt, safeAttachments);

        JsonNode root = openAiChatClient.parseJson(rawJson);
        JsonNode resultsNode = root.path("results");
        if (resultsNode.isArray()) {
            for (JsonNode node : resultsNode) {
                int idx = node.path("index").asInt(-1);
                if (idx < 0 || idx >= questions.size()) continue;
                String rawStatus = node.path("status").asText("").trim().toUpperCase(Locale.ROOT);
                GroundingStatus status = "GROUNDED".equals(rawStatus)
                        ? GroundingStatus.GROUNDED
                        : GroundingStatus.UNGROUNDED;
                String note = node.path("note").asText("").trim();
                if (note.isBlank()) {
                    note = status == GroundingStatus.GROUNDED
                            ? "Supported by the selected room materials."
                            : "Topic or answer key not found in the selected room materials.";
                }
                results.put(idx, new QuestionGroundingResult(status, note));
            }
        }

        // Fail closed: any question omitted by the AI response defaults to UNGROUNDED
        for (int i = 0; i < questions.size(); i++) {
            results.putIfAbsent(i, new QuestionGroundingResult(
                    GroundingStatus.UNGROUNDED,
                    "Grounding check did not verify this question against the selected room materials."
            ));
        }
        return results;
    }
}
