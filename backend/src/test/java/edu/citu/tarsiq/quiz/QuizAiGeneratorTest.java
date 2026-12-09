package edu.citu.tarsiq.quiz;

import edu.citu.tarsiq.ai.OpenAiChatClient;
import edu.citu.tarsiq.quiz.entity.DifficultyLevel;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class QuizAiGeneratorTest {

    @Test
    @DisplayName("Parses markdown-fenced JSON response into valid quiz draft")
    void parsesFencedJsonResponse() {
        OpenAiChatClient chatClient = new OpenAiChatClient(
                new ObjectMapper(),
                "https://generativelanguage.googleapis.com/v1beta/openai",
                "test-real-key",
                "gemini-3.5-flash-lite"
        );
        QuizAiGenerator generator = new QuizAiGenerator(chatClient);

        String fencedJson = """
                Here is the generated quiz:
                ```json
                {
                  "title": "Database Normalization",
                  "description": "Tests 1NF through 3NF.",
                  "questions": [
                    {
                      "questionText": "Which normal form removes partial dependencies?",
                      "optionA": "1NF",
                      "optionB": "2NF",
                      "optionC": "3NF",
                      "optionD": "BCNF",
                      "correctOption": "Option B",
                      "explanation": "2NF removes partial dependencies on a composite key.",
                      "difficulty": "MEDIUM"
                    }
                  ]
                }
                ```
                """;

        QuizAiGenerator.GeneratedQuizDraft draft = generator.parseGeneratedQuiz(
                fencedJson,
                "db-notes.pdf",
                DifficultyLevel.MEDIUM
        );

        assertEquals("Database Normalization", draft.title());
        assertEquals(1, draft.questions().size());
        assertEquals("B", draft.questions().get(0).correctOption());
        assertEquals(DifficultyLevel.MEDIUM, draft.questions().get(0).difficulty());
    }

    @Test
    @DisplayName("Resolves Gemini fallback models and skips retired gemini-2.5-flash")
    void resolvesGeminiFallbackModels() {
        OpenAiChatClient chatClient = new OpenAiChatClient(
                new ObjectMapper(),
                "https://generativelanguage.googleapis.com/v1beta/openai",
                "test-real-key",
                "gemini-2.5-flash"
        );

        List<String> candidates = chatClient.resolveCandidateModels();
        assertFalse(candidates.contains("gemini-2.5-flash"));
        assertEquals("gemini-3.5-flash-lite", candidates.get(0));
        assertTrue(candidates.contains("gemini-flash-lite-latest"));
        assertTrue(candidates.contains("gemini-3.8-flash"));
    }
}
