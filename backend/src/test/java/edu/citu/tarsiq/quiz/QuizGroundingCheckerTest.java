package edu.citu.tarsiq.quiz;

import edu.citu.tarsiq.ai.OpenAiChatClient;
import edu.citu.tarsiq.material.entity.Material;
import edu.citu.tarsiq.quiz.entity.GroundingStatus;
import edu.citu.tarsiq.quiz.entity.Question;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class QuizGroundingCheckerTest {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    @Mock
    private OpenAiChatClient openAiChatClient;

    @Test
    @DisplayName("Fails closed to UNGROUNDED when AI API key is not configured")
    void defaultsToUngroundedWhenAiNotConfigured() {
        when(openAiChatClient.isConfigured()).thenReturn(false);

        QuizGroundingChecker checker = new QuizGroundingChecker(openAiChatClient);
        Question q1 = Question.builder().id(1L).questionText("What is paging?").correctOption("A").build();
        Material mat = Material.builder().id(10L).originalFilename("os.pdf").extractedText("Paging notes").build();

        Map<Integer, QuizGroundingChecker.QuestionGroundingResult> results =
                checker.verifyQuestions(List.of(q1), List.of(mat), List.of());

        assertEquals(GroundingStatus.UNGROUNDED, results.get(0).status());
    }

    @Test
    @DisplayName("Fails closed to UNGROUNDED for omitted question indices and unknown statuses")
    void defaultsOmittedAndUnknownStatusesToUngrounded() throws Exception {
        String rawJson = """
                {
                  "results": [
                    {"index": 0, "status": "GROUNDED", "note": "Covered on slide 2."},
                    {"index": 1, "status": "MAYBE", "note": "Unclear."}
                  ]
                }
                """;
        when(openAiChatClient.isConfigured()).thenReturn(true);
        when(openAiChatClient.completeJson(anyString(), anyString())).thenReturn(rawJson);
        when(openAiChatClient.parseJson(rawJson)).thenReturn(OBJECT_MAPPER.readTree(rawJson));

        QuizGroundingChecker checker = new QuizGroundingChecker(openAiChatClient);
        Question q0 = Question.builder().id(1L).questionText("Q0").correctOption("A").build();
        Question q1 = Question.builder().id(2L).questionText("Q1").correctOption("B").build();
        Question q2 = Question.builder().id(3L).questionText("Q2").correctOption("C").build();
        Material mat = Material.builder().id(10L).originalFilename("os.pdf").extractedText("OS notes").build();

        Map<Integer, QuizGroundingChecker.QuestionGroundingResult> results =
                checker.verifyQuestions(List.of(q0, q1, q2), List.of(mat), List.of());

        assertEquals(GroundingStatus.GROUNDED, results.get(0).status());
        assertEquals(GroundingStatus.UNGROUNDED, results.get(1).status());
        assertEquals(GroundingStatus.UNGROUNDED, results.get(2).status());
    }
}
