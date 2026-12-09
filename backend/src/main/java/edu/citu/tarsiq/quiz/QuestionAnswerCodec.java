package edu.citu.tarsiq.quiz;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Encodes, decodes, and evaluates multiple accepted answers for Identification questions.
 */
public final class QuestionAnswerCodec {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
    private static final TypeReference<List<String>> STRING_LIST_TYPE = new TypeReference<>() {};

    private QuestionAnswerCodec() {}

    public static List<String> sanitizeAcceptedAnswers(List<String> rawAnswers) {
        if (rawAnswers == null || rawAnswers.isEmpty()) {
            return List.of();
        }
        Set<String> deduped = new LinkedHashSet<>();
        for (String item : rawAnswers) {
            if (item == null) {
                continue;
            }
            String trimmed = item.trim();
            if (!trimmed.isEmpty()) {
                deduped.add(trimmed);
            }
        }
        return new ArrayList<>(deduped);
    }

    public static String encodeAcceptedAnswers(List<String> rawAnswers) {
        List<String> sanitized = sanitizeAcceptedAnswers(rawAnswers);
        if (sanitized.isEmpty()) {
            return null;
        }
        return OBJECT_MAPPER.writeValueAsString(sanitized);
    }

    public static List<String> decodeAcceptedAnswers(String encoded) {
        if (encoded == null || encoded.isBlank()) {
            return List.of();
        }
        String trimmed = encoded.trim();
        if (trimmed.startsWith("[")) {
            try {
                List<String> parsed = OBJECT_MAPPER.readValue(trimmed, STRING_LIST_TYPE);
                return sanitizeAcceptedAnswers(parsed);
            } catch (Exception ignored) {
                // Fall back to treating raw text as a single accepted answer.
            }
        }
        return List.of(trimmed);
    }

    public static boolean matchesIdentificationAnswer(
            String submittedText,
            String encodedAcceptedAnswers,
            boolean caseSensitive
    ) {
        if (submittedText == null || submittedText.isBlank()) {
            return false;
        }
        String candidate = submittedText.trim();
        List<String> accepted = decodeAcceptedAnswers(encodedAcceptedAnswers);
        for (String expected : accepted) {
            if (caseSensitive ? expected.equals(candidate) : expected.equalsIgnoreCase(candidate)) {
                return true;
            }
        }
        return false;
    }
}
