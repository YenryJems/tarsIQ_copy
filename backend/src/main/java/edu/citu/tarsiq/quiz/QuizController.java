package edu.citu.tarsiq.quiz;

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

import edu.citu.tarsiq.quiz.dto.CreateManualQuizRequest;
import edu.citu.tarsiq.quiz.dto.DraftQuestionsResponse;
import edu.citu.tarsiq.quiz.dto.DraftRoomQuestionsRequest;
import edu.citu.tarsiq.quiz.dto.GenerateQuizRequest;
import edu.citu.tarsiq.quiz.dto.PublishQuizRequest;
import edu.citu.tarsiq.quiz.dto.QuizDetailResponse;
import edu.citu.tarsiq.quiz.dto.QuizSummaryResponse;
import edu.citu.tarsiq.quiz.dto.UpdateQuizAccessRequest;
import edu.citu.tarsiq.quiz.dto.UpdateQuizRequest;
import edu.citu.tarsiq.auth.entity.User;
import edu.citu.tarsiq.quiz.QuizService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequiredArgsConstructor
public class QuizController {

    private final QuizService quizService;

    @PostMapping("/api/materials/{materialId}/generate-quiz")
    public ResponseEntity<QuizDetailResponse> generateQuiz(
            @PathVariable Long materialId,
            @Valid @RequestBody(required = false) GenerateQuizRequest request,
            @AuthenticationPrincipal User user
    ) {
        QuizDetailResponse response = quizService.generateQuizFromMaterial(
                materialId,
                request,
                user.getEmail()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/api/materials/{materialId}/draft-questions")
    public ResponseEntity<DraftQuestionsResponse> draftQuestions(
            @PathVariable Long materialId,
            @Valid @RequestBody(required = false) GenerateQuizRequest request,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(
                quizService.draftQuestionsFromMaterial(materialId, request, user.getEmail())
        );
    }

    @PostMapping("/api/rooms/{roomId}/draft-questions")
    public ResponseEntity<DraftQuestionsResponse> draftRoomQuestions(
            @PathVariable Long roomId,
            @Valid @RequestBody DraftRoomQuestionsRequest request,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(
                quizService.draftQuestionsFromRoomMaterials(roomId, request, user.getEmail())
        );
    }

    @PostMapping("/api/quizzes/{quizId}/check-grounding")
    public ResponseEntity<QuizDetailResponse> checkQuizGrounding(
            @PathVariable Long quizId,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(
                quizService.checkQuizGrounding(quizId, user.getEmail())
        );
    }

    @PostMapping("/api/rooms/{roomId}/quizzes")
    public ResponseEntity<QuizDetailResponse> createManualQuiz(
            @PathVariable Long roomId,
            @Valid @RequestBody CreateManualQuizRequest request,
            @AuthenticationPrincipal User user
    ) {
        QuizDetailResponse response = quizService.createManualQuiz(
                roomId,
                request,
                user.getEmail()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PutMapping("/api/quizzes/{quizId}")
    public ResponseEntity<QuizDetailResponse> updateQuiz(
            @PathVariable Long quizId,
            @Valid @RequestBody UpdateQuizRequest request,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(quizService.updateQuiz(quizId, request, user.getEmail()));
    }

    @GetMapping("/api/quizzes")
    public ResponseEntity<List<QuizSummaryResponse>> getMyQuizzes(
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(quizService.getMyQuizzes(user.getEmail()));
    }

    @GetMapping("/api/rooms/{roomId}/quizzes")
    public ResponseEntity<List<QuizSummaryResponse>> getRoomQuizzes(
            @PathVariable Long roomId,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(quizService.getQuizzesByRoom(roomId, user.getEmail()));
    }

    @GetMapping("/api/quizzes/{quizId}")
    public ResponseEntity<QuizDetailResponse> getQuizById(
            @PathVariable Long quizId,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(quizService.getQuizById(quizId, user.getEmail()));
    }

    @PatchMapping("/api/quizzes/{quizId}/publish")
    public ResponseEntity<QuizSummaryResponse> setPublished(
            @PathVariable Long quizId,
            @Valid @RequestBody PublishQuizRequest request,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(
                quizService.setPublished(quizId, request.published(), user.getEmail())
        );
    }

    @PatchMapping("/api/quizzes/{quizId}/retake")
    public ResponseEntity<QuizSummaryResponse> updateQuizAccess(
            @PathVariable Long quizId,
            @Valid @RequestBody UpdateQuizAccessRequest request,
            @AuthenticationPrincipal User user
    ) {
        return ResponseEntity.ok(
                quizService.updateQuizAccess(quizId, request, user.getEmail())
        );
    }

    @DeleteMapping("/api/quizzes/{quizId}")
    public ResponseEntity<Void> deleteQuiz(
            @PathVariable Long quizId,
            @AuthenticationPrincipal User user
    ) {
        quizService.deleteQuiz(quizId, user.getEmail());
        return ResponseEntity.noContent().build();
    }
}
