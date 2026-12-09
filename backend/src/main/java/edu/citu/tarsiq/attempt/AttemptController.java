package edu.citu.tarsiq.attempt;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import edu.citu.tarsiq.attempt.dto.AttemptResponse;
import edu.citu.tarsiq.attempt.dto.ExamProgressResponse;
import edu.citu.tarsiq.attempt.dto.GradeAttemptAnswerRequest;
import edu.citu.tarsiq.attempt.dto.ReopenAttemptRequest;
import edu.citu.tarsiq.attempt.dto.SaveExamProgressRequest;
import edu.citu.tarsiq.attempt.dto.SubmitAttemptRequest;
import edu.citu.tarsiq.attempt.dto.SubmitMicroDefenseRequest;
import edu.citu.tarsiq.attempt.dto.TriageDecisionRequest;
import edu.citu.tarsiq.auth.entity.User;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
public class AttemptController {

    private final AttemptService attemptService;
    private final ExamProgressService examProgressService;

    @GetMapping("/api/quizzes/{quizId}/progress")
    public ResponseEntity<ExamProgressResponse> getExamProgress(
            @PathVariable Long quizId,
            @AuthenticationPrincipal User user
    ) {
        return examProgressService.getProgress(quizId, user.getEmail())
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @PutMapping("/api/quizzes/{quizId}/progress")
    public ResponseEntity<ExamProgressResponse> saveExamProgress(
            @PathVariable Long quizId,
            @Valid @RequestBody SaveExamProgressRequest request,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(
                examProgressService.saveProgress(quizId, request, user.getEmail())
        );
    }

    @PostMapping("/api/quizzes/{quizId}/attempts")
    public ResponseEntity<AttemptResponse> submitAttempt(
            @PathVariable Long quizId,
            @Valid @RequestBody SubmitAttemptRequest request,
            @AuthenticationPrincipal User user
    ) {
        AttemptResponse response = attemptService.submitAttempt(quizId, request, user.getEmail());
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/api/attempts/{attemptId}/micro-defenses/{microDefenseId}")
    public ResponseEntity<AttemptResponse> submitMicroDefense(
            @PathVariable Long attemptId,
            @PathVariable Long microDefenseId,
            @Valid @RequestBody SubmitMicroDefenseRequest request,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(
                attemptService.submitMicroDefense(attemptId, microDefenseId, request, user.getEmail())
        );
    }

    @GetMapping("/api/rooms/{roomId}/attempts")
    public ResponseEntity<List<AttemptResponse>> getRoomAttempts(
            @PathVariable Long roomId,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(attemptService.getAttemptsByRoom(roomId, user.getEmail()));
    }

    @GetMapping("/api/attempts/{attemptId}")
    public ResponseEntity<AttemptResponse> getAttemptById(
            @PathVariable Long attemptId,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(attemptService.getAttemptById(attemptId, user.getEmail()));
    }

    @PatchMapping("/api/attempts/{attemptId}/triage")
    public ResponseEntity<AttemptResponse> triageAttempt(
            @PathVariable Long attemptId,
            @Valid @RequestBody TriageDecisionRequest request,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(
                attemptService.triageAttempt(attemptId, request, user.getEmail())
        );
    }

    @PatchMapping("/api/attempts/{attemptId}/reopen")
    public ResponseEntity<AttemptResponse> reopenAttempt(
            @PathVariable Long attemptId,
            @Valid @RequestBody ReopenAttemptRequest request,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(
                attemptService.reopenAttempt(attemptId, request, user.getEmail())
        );
    }

    @PatchMapping("/api/attempts/{attemptId}/answers/{answerId}/grade")
    public ResponseEntity<AttemptResponse> gradeAttemptAnswer(
            @PathVariable Long attemptId,
            @PathVariable Long answerId,
            @Valid @RequestBody GradeAttemptAnswerRequest request,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(
                attemptService.gradeAttemptAnswer(attemptId, answerId, request, user.getEmail())
        );
    }

    @DeleteMapping("/api/attempts/{attemptId}")
    public ResponseEntity<Void> deleteAttempt(
            @PathVariable Long attemptId,
            @AuthenticationPrincipal User user
    ) {
        attemptService.deleteAttempt(attemptId, user.getEmail());
        return ResponseEntity.noContent().build();
    }
}
