package edu.citu.tarsiq.material;

import edu.citu.tarsiq.ai.OpenAiChatClient;
import edu.citu.tarsiq.material.dto.StudyGuideResponse;
import edu.citu.tarsiq.material.entity.Material;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
public class StudyGuideAiGenerator {

    private static final int MAX_COMBINED_CHARS = 24_000;

    private final OpenAiChatClient openAiChatClient;

    public StudyGuideResponse generateStudyGuide(
            String roomTitle,
            List<Material> materials,
            String focusTopic,
            String style
    ) {
        return generateStudyGuide(roomTitle, materials, List.of(), focusTopic, style);
    }

    public StudyGuideResponse generateStudyGuide(
            String roomTitle,
            List<Material> materials,
            List<OpenAiChatClient.MediaAttachment> attachments,
            String focusTopic,
            String style
    ) {
        List<OpenAiChatClient.MediaAttachment> safeAttachments = attachments != null ? attachments : List.of();
        List<String> sourceNames = materials.stream()
                .map(Material::getOriginalFilename)
                .toList();

        if (!openAiChatClient.isConfigured()) {
            log.warn("OpenAI-compatible API key not configured; returning deterministic study guide fallback.");
            return buildFallbackStudyGuide(roomTitle, materials, sourceNames, focusTopic, style);
        }

        String combinedText = buildCombinedMaterialText(materials);
        String styleInstruction = switch (style) {
            case "CONCISE" -> "Keep explanations crisp and high-yield (3-5 key concepts, 3-4 checklist items, 3 self-check questions).";
            case "DETAILED" -> "Provide thorough conceptual explanations with clear examples (6-8 key concepts, 5-6 checklist items, 5 self-check questions).";
            default -> "Focus on exam-ready mastery, common pitfalls, and active recall (5-6 key concepts, 4-5 checklist items, 4 self-check questions).";
        };

        String focusLine = focusTopic != null
                ? "Pay special attention to this student focus topic: \"" + focusTopic + "\"."
                : "Cover the most important concepts across the provided room materials.";

        String systemPrompt = """
                You are an expert academic tutor for tarsIQ Practice Studio.
                Create a clear, structured study guide strictly grounded in the provided room study materials (including any attached PDF pages, slides, charts, or diagrams).
                Do not invent facts that contradict the source material.
                Return ONLY valid JSON with this exact schema:
                {
                  "title": "Clear study guide title",
                  "overview": "2-4 sentence synthesis of the core ideas",
                  "keyConcepts": [
                    { "term": "Concept name", "explanation": "Clear explanation grounded in the material" }
                  ],
                  "studyChecklist": [
                    "Actionable review objective 1"
                  ],
                  "practicePrompts": [
                    {
                      "question": "Active recall question to test understanding",
                      "hint": "Short nudge without giving away the whole answer",
                      "answer": "Concise model answer grounded in the material"
                    }
                  ]
                }
                """;

        String userPrompt = combinedText.isBlank()
                ? """
                  Room: %s
                  Style: %s
                  %s
                  %s

                  Read the attached room file(s) directly (%s), including diagrams, visual slides, and text.
                  """.formatted(
                        roomTitle != null ? roomTitle : "Study Room",
                        style,
                        styleInstruction,
                        focusLine,
                        String.join(", ", sourceNames)
                )
                : """
                  Room: %s
                  Style: %s
                  %s
                  %s

                  Source materials%s:
                  %s
                  """.formatted(
                        roomTitle != null ? roomTitle : "Study Room",
                        style,
                        styleInstruction,
                        focusLine,
                        safeAttachments.isEmpty() ? "" : " (also inspect the attached original files for diagrams/slides)",
                        combinedText
                );

        String rawJson = safeAttachments.isEmpty()
                ? openAiChatClient.completeJson(systemPrompt, userPrompt)
                : openAiChatClient.completeJsonWithAttachments(systemPrompt, userPrompt, safeAttachments);
        JsonNode root = openAiChatClient.parseJson(rawJson);

        String title = nonBlankOrDefault(
                root.path("title").asText(""),
                focusTopic != null ? "Study Guide: " + focusTopic : (roomTitle != null ? roomTitle + " Study Guide" : "Room Study Guide")
        );
        String overview = nonBlankOrDefault(
                root.path("overview").asText(""),
                "Review the core definitions, relationships, and practice prompts extracted from your room study materials."
        );

        List<StudyGuideResponse.ConceptItem> concepts = new ArrayList<>();
        JsonNode conceptsNode = root.path("keyConcepts");
        if (conceptsNode.isArray()) {
            for (JsonNode item : conceptsNode) {
                String term = item.path("term").asText("").trim();
                String explanation = item.path("explanation").asText("").trim();
                if (!term.isBlank() && !explanation.isBlank()) {
                    concepts.add(new StudyGuideResponse.ConceptItem(term, explanation));
                }
            }
        }

        List<String> checklist = new ArrayList<>();
        JsonNode checklistNode = root.path("studyChecklist");
        if (checklistNode.isArray()) {
            for (JsonNode item : checklistNode) {
                String text = item.asText("").trim();
                if (!text.isBlank()) {
                    checklist.add(text);
                }
            }
        }

        List<StudyGuideResponse.PracticePrompt> prompts = new ArrayList<>();
        JsonNode promptsNode = root.path("practicePrompts");
        if (promptsNode.isArray()) {
            for (JsonNode item : promptsNode) {
                String q = item.path("question").asText("").trim();
                String hint = item.path("hint").asText("").trim();
                String answer = item.path("answer").asText("").trim();
                if (!q.isBlank() && !answer.isBlank()) {
                    prompts.add(new StudyGuideResponse.PracticePrompt(
                            q,
                            hint.isBlank() ? "Recall the core definition from your room notes." : hint,
                            answer
                    ));
                }
            }
        }

        if (concepts.isEmpty() && checklist.isEmpty() && prompts.isEmpty()) {
            return buildFallbackStudyGuide(roomTitle, materials, sourceNames, focusTopic, style);
        }

        return new StudyGuideResponse(
                title,
                overview,
                concepts,
                checklist,
                prompts,
                sourceNames,
                style,
                Instant.now()
        );
    }

    public StudyGuideResponse reviseStudyGuide(
            StudyGuideResponse existingGuide,
            List<Material> materials,
            List<OpenAiChatClient.MediaAttachment> attachments,
            String instruction
    ) {
        List<OpenAiChatClient.MediaAttachment> safeAttachments = attachments != null ? attachments : List.of();
        List<String> sourceNames = materials != null && !materials.isEmpty()
                ? materials.stream().map(Material::getOriginalFilename).toList()
                : (existingGuide.sourceMaterials() != null ? existingGuide.sourceMaterials() : List.of());

        if (!openAiChatClient.isConfigured()) {
            log.warn("OpenAI-compatible API key not configured; applying deterministic fallback revision.");
            String revisedOverview = (existingGuide.overview() != null ? existingGuide.overview() : "")
                    + "\n\n[AI Revision Note: " + instruction.trim() + "]";
            return new StudyGuideResponse(
                    existingGuide.id(),
                    existingGuide.title(),
                    revisedOverview.trim(),
                    existingGuide.keyConcepts(),
                    existingGuide.studyChecklist(),
                    existingGuide.practicePrompts(),
                    sourceNames,
                    existingGuide.sourceMaterialIds(),
                    existingGuide.style(),
                    existingGuide.generatedAt(),
                    Instant.now()
            );
        }

        String combinedText = materials != null && !materials.isEmpty()
                ? buildCombinedMaterialText(materials)
                : "";

        String systemPrompt = """
                You are an expert academic tutor for tarsIQ Practice Studio.
                You are revising an EXISTING saved study guide according to the student's edit instruction while keeping all facts grounded in the room study materials.
                Preserve sections the student did not ask to remove, and apply their requested changes thoughtfully.
                Return ONLY valid JSON with this exact schema:
                {
                  "title": "Updated study guide title",
                  "overview": "Updated overview",
                  "keyConcepts": [
                    { "term": "Concept name", "explanation": "Clear explanation" }
                  ],
                  "studyChecklist": [
                    "Actionable review objective"
                  ],
                  "practicePrompts": [
                    {
                      "question": "Active recall question",
                      "hint": "Short hint",
                      "answer": "Concise model answer"
                    }
                  ]
                }
                """;

        StringBuilder existingSummary = new StringBuilder();
        existingSummary.append("Title: ").append(existingGuide.title()).append("\n");
        existingSummary.append("Overview: ").append(existingGuide.overview()).append("\n");
        existingSummary.append("Key Concepts:\n");
        for (StudyGuideResponse.ConceptItem c : existingGuide.keyConcepts()) {
            existingSummary.append("- ").append(c.term()).append(": ").append(c.explanation()).append("\n");
        }
        existingSummary.append("Review Checklist:\n");
        for (String item : existingGuide.studyChecklist()) {
            existingSummary.append("- ").append(item).append("\n");
        }
        existingSummary.append("Self-Check Questions:\n");
        for (StudyGuideResponse.PracticePrompt p : existingGuide.practicePrompts()) {
            existingSummary.append("- Q: ").append(p.question())
                    .append(" | Hint: ").append(p.hint())
                    .append(" | Answer: ").append(p.answer()).append("\n");
        }

        String userPrompt = """
                STUDENT EDIT INSTRUCTION:
                %s

                EXISTING STUDY GUIDE:
                %s

                SOURCE ROOM MATERIALS (%s):
                %s
                """.formatted(
                instruction.trim(),
                existingSummary,
                String.join(", ", sourceNames),
                combinedText.isBlank() ? "(Refer to attached room files directly.)" : combinedText
        );

        String rawJson = safeAttachments.isEmpty()
                ? openAiChatClient.completeJson(systemPrompt, userPrompt)
                : openAiChatClient.completeJsonWithAttachments(systemPrompt, userPrompt, safeAttachments);
        JsonNode root = openAiChatClient.parseJson(rawJson);

        String title = nonBlankOrDefault(root.path("title").asText(""), existingGuide.title());
        String overview = nonBlankOrDefault(root.path("overview").asText(""), existingGuide.overview());

        List<StudyGuideResponse.ConceptItem> concepts = new ArrayList<>();
        JsonNode conceptsNode = root.path("keyConcepts");
        if (conceptsNode.isArray()) {
            for (JsonNode item : conceptsNode) {
                String term = item.path("term").asText("").trim();
                String explanation = item.path("explanation").asText("").trim();
                if (!term.isBlank() && !explanation.isBlank()) {
                    concepts.add(new StudyGuideResponse.ConceptItem(term, explanation));
                }
            }
        }
        if (concepts.isEmpty()) {
            concepts = existingGuide.keyConcepts();
        }

        List<String> checklist = new ArrayList<>();
        JsonNode checklistNode = root.path("studyChecklist");
        if (checklistNode.isArray()) {
            for (JsonNode item : checklistNode) {
                String text = item.asText("").trim();
                if (!text.isBlank()) {
                    checklist.add(text);
                }
            }
        }
        if (checklist.isEmpty()) {
            checklist = existingGuide.studyChecklist();
        }

        List<StudyGuideResponse.PracticePrompt> prompts = new ArrayList<>();
        JsonNode promptsNode = root.path("practicePrompts");
        if (promptsNode.isArray()) {
            for (JsonNode item : promptsNode) {
                String q = item.path("question").asText("").trim();
                String hint = item.path("hint").asText("").trim();
                String answer = item.path("answer").asText("").trim();
                if (!q.isBlank() && !answer.isBlank()) {
                    prompts.add(new StudyGuideResponse.PracticePrompt(
                            q,
                            hint.isBlank() ? "Recall the core definition from your room notes." : hint,
                            answer
                    ));
                }
            }
        }
        if (prompts.isEmpty()) {
            prompts = existingGuide.practicePrompts();
        }

        return new StudyGuideResponse(
                existingGuide.id(),
                title,
                overview,
                concepts,
                checklist,
                prompts,
                sourceNames,
                existingGuide.sourceMaterialIds(),
                existingGuide.style(),
                existingGuide.generatedAt(),
                Instant.now()
        );
    }

    private String buildCombinedMaterialText(List<Material> materials) {
        StringBuilder sb = new StringBuilder();
        int perMaterialBudget = Math.max(2000, MAX_COMBINED_CHARS / Math.max(1, materials.size()));
        for (Material m : materials) {
            String text = m.getExtractedText() == null ? "" : m.getExtractedText().trim();
            if (text.isEmpty()) {
                continue;
            }
            sb.append("--- FILE: ").append(m.getOriginalFilename()).append(" ---\n");
            if (text.length() > perMaterialBudget) {
                sb.append(text, 0, perMaterialBudget).append("\n[...truncated...]\n\n");
            } else {
                sb.append(text).append("\n\n");
            }
            if (sb.length() >= MAX_COMBINED_CHARS) {
                break;
            }
        }
        return sb.toString();
    }

    private StudyGuideResponse buildFallbackStudyGuide(
            String roomTitle,
            List<Material> materials,
            List<String> sourceNames,
            String focusTopic,
            String style
    ) {
        String title = focusTopic != null
                ? "Study Guide: " + focusTopic
                : (roomTitle != null ? roomTitle + " Study Guide" : "Room Study Guide");

        String firstSnippet = materials.stream()
                .map(Material::getExtractedText)
                .filter(t -> t != null && !t.isBlank())
                .map(t -> t.trim().replaceAll("\\s+", " "))
                .findFirst()
                .map(t -> t.length() > 260 ? t.substring(0, 260) + "..." : t)
                .orElse("Review your uploaded room materials before attempting timed exams.");

        return new StudyGuideResponse(
                title,
                "Generated from " + sourceNames.size() + " room material(s): " + firstSnippet,
                List.of(
                        new StudyGuideResponse.ConceptItem(
                                "Core Room Material",
                                "Focus on the main definitions and examples covered in " + String.join(", ", sourceNames) + "."
                        )
                ),
                List.of(
                        "Review the main headings and definitions in " + sourceNames.get(0),
                        "Explain each major concept in your own words without looking at your notes."
                ),
                List.of(
                        new StudyGuideResponse.PracticePrompt(
                                "What are the key takeaways from " + sourceNames.get(0) + "?",
                                "Start with the primary concepts introduced at the beginning of the file.",
                                firstSnippet
                        )
                ),
                sourceNames,
                style,
                Instant.now()
        );
    }

    private static String nonBlankOrDefault(String value, String fallback) {
        return (value != null && !value.isBlank()) ? value.trim() : fallback;
    }
}
