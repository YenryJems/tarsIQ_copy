package edu.citu.tarsiq.attempt;

import java.util.ArrayList;
import java.util.List;

import edu.citu.tarsiq.quiz.entity.Question;
import edu.citu.tarsiq.quiz.entity.QuestionType;
import org.springframework.stereotype.Component;

@Component
public class AnomalyEvaluator {

    private static final int DEFAULT_EXPECTED_SECONDS = 30;
    private static final int MIN_REASONABLE_FLOOR_SECONDS = 3;
    private static final int ESSAY_SUSPICIOUS_MIN_WORDS = 35;
    private static final double ESSAY_MAX_HUMAN_WPM = 130.0;

    public AnomalyResult evaluate(Question question, int timeSpentSeconds, int tabSwitches) {
        return evaluate(question, true, null, timeSpentSeconds, tabSwitches, 0);
    }

    public AnomalyResult evaluate(
            Question question,
            boolean isCorrect,
            String answerText,
            int timeSpentSeconds,
            int tabSwitches,
            int fullscreenExits
    ) {
        int expectedSec = question.getExpectedTimeSeconds() != null
                ? question.getExpectedTimeSeconds()
                : DEFAULT_EXPECTED_SECONDS;
        int minReasonableSec = Math.max(MIN_REASONABLE_FLOOR_SECONDS, expectedSec / 4);

        int sanitizedTime = Math.max(0, timeSpentSeconds);
        boolean speedAnomaly = false;
        if (question.resolvedQuestionType() == QuestionType.ESSAY) {
            int wordCount = countWords(answerText);
            if (wordCount >= ESSAY_SUSPICIOUS_MIN_WORDS) {
                if (sanitizedTime <= 0) {
                    speedAnomaly = true;
                } else {
                    double wpm = (wordCount * 60.0) / sanitizedTime;
                    speedAnomaly = sanitizedTime <= minReasonableSec || wpm > ESSAY_MAX_HUMAN_WPM;
                }
            }
        } else {
            // MNAR / rapid guessing guard: fast WRONG answers are not flagged as speed anomalies,
            // but timeSpentSeconds == 0 on a correct answer MUST be flagged (prevents 0s telemetry bypass).
            speedAnomaly = isCorrect && sanitizedTime <= minReasonableSec;
        }

        boolean tabAnomaly = tabSwitches > 0;
        boolean fullscreenAnomaly = fullscreenExits > 0;
        boolean flagged = speedAnomaly || tabAnomaly || fullscreenAnomaly;

        if (!flagged) {
            return new AnomalyResult(false, null);
        }

        List<String> tags = new ArrayList<>();
        List<String> details = new ArrayList<>();

        if (speedAnomaly) {
            tags.add("SPEED_ANOMALY");
            details.add("%ds vs %ds expected".formatted(sanitizedTime, expectedSec));
        }
        if (tabAnomaly) {
            tags.add("TAB_SWITCH");
            details.add("%d tab switch%s".formatted(tabSwitches, tabSwitches == 1 ? "" : "es"));
        }
        if (fullscreenAnomaly) {
            tags.add("FULLSCREEN_EXIT");
            details.add("%d fullscreen exit%s".formatted(fullscreenExits, fullscreenExits == 1 ? "" : "s"));
        }

        String flagReason = String.join(" & ", tags) + " (" + String.join(", ", details) + ")";
        return new AnomalyResult(true, flagReason);
    }

    private static int countWords(String text) {
        if (text == null || text.isBlank()) {
            return 0;
        }
        return text.trim().split("\\s+").length;
    }

    public record AnomalyResult(boolean flagged, String flagReason) {}
}
