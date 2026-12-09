# Sequence Diagrams

## 1. Room Creation, Material Upload & Grounded / Manual Exam Authoring (Proctor Flow)

```mermaid
sequenceDiagram
    actor Proctor
    participant SPA as React + Tailwind SPA
    participant RoomAPI as RoomController
    participant MatAPI as MaterialController
    participant Tika as DocumentExtractionService (Tika)
    participant QuizAPI as QuizController
    participant AI as QuizAiGenerator (OpenAiChatClient)
    participant DB as Supabase PostgreSQL

    Proctor->>SPA: Create Room (title, description)
    SPA->>RoomAPI: POST /api/rooms
    RoomAPI->>DB: Save Room (proctor = current user, 6-char joinCode)
    RoomAPI-->>SPA: 201 Created (Room + joinCode)

    Proctor->>SPA: Upload Syllabus / PDF / Notes
    SPA->>MatAPI: POST /api/rooms/{roomId}/materials
    MatAPI->>Tika: Extract plain text immediately
    MatAPI->>DB: Save Material with extractedText (COMPLETED)
    MatAPI-->>SPA: 201 Created (extractedTextLength)

    alt AI Exam Generation (Grounded)
        Proctor->>SPA: Click "Generate Exam" (count, difficulty, timeLimit, deadline)
        SPA->>QuizAPI: POST /api/materials/{materialId}/generate-quiz
        QuizAPI->>AI: Send extractedText + structured JSON prompt
        AI-->>QuizAPI: MCQs (A-D, correctOption, difficulty, expectedTimeSeconds)
        QuizAPI->>DB: Save Quiz (GROUNDED) & Questions
        QuizAPI-->>SPA: Return QuizDetailResponse for Review & Publish
    else Manual Exam Builder (MCQ / Identification / Essay)
        Proctor->>SPA: Select Reference Material(s) OR Explicit "Not Grounded" + Author Questions
        SPA->>QuizAPI: POST /api/rooms/{roomId}/quizzes
        QuizAPI->>DB: Save Quiz (GROUNDED or UNGROUNDED) + referenceMaterials + Questions
        QuizAPI-->>SPA: 201 Created (QuizDetailResponse)
    end
```

## 2. Auto-Saved Locked Timed Exam, Silent Telemetry, Concept Reflection & Proctor `Results & review`

```mermaid
sequenceDiagram
    actor TestTaker as Test Taker
    actor Proctor
    participant SPA as React Exam UI (Locked + Auto-Save + Telemetry)
    participant API as AttemptController
    participant AI as MicroDefenseAiEvaluator
    participant DB as Supabase PostgreSQL

    TestTaker->>SPA: Review Exam Consent (shows Ungrounded warning if UNGROUNDED)
    TestTaker->>SPA: Start / Resume Published Timed Exam
    SPA->>API: GET /api/quizzes/{quizId}/progress
    API->>DB: Load active ExamProgress (if any)
    API-->>SPA: Saved draft or 204 No Content

    Note over SPA: Copy/Cut/Paste/Right-Click Disabled (Typing allowed in ID/Essay inputs)
    loop Every 15s + debounced on answer/nav (+ instant localStorage crash backup)
        SPA->>API: PUT /api/quizzes/{quizId}/progress
        API->>DB: Upsert ExamProgress (answers, remainingSeconds, timing, tabSwitches)
    end

    TestTaker->>SPA: Submit Exam Answers + Telemetry
    SPA->>API: POST /api/quizzes/{quizId}/attempts
    API->>API: Auto-grade MCQ & Identification; mark Essay pending manual grade; compute item-adjusted avg finish time
    API->>DB: Delete ExamProgress & Save Attempt + AttemptAnswers

    alt Speed Anomaly or Tab Switch Detected (Silent to Test Taker)
        API->>AI: Generate neutral ungraded Concept Reflection prompt (150s expected)
        API->>DB: Save Attempt (NEEDS_WATCHING) & pending MicroDefense
        API-->>SPA: Return redacted AttemptResponse (triage/flags stripped) + neutral Reflection prompt
        TestTaker->>SPA: Write & Submit Concept Reflection
        SPA->>API: POST /api/attempts/{attemptId}/micro-defenses/{microDefenseId}
        API->>AI: Analyze conceptual accuracy + WPM/time plausibility
        AI-->>API: Plausibility flag & Proctor-only analysis
        API->>DB: Save MicroDefense reflection + AI analysis (Attempt stays NEEDS_WATCHING)
        API-->>SPA: Return redacted AttemptResponse (shows neutral "Submitted")
    else No Anomaly Detected
        API->>DB: Save Attempt (triageStatus = VERIFIED)
        API-->>SPA: Return redacted AttemptResponse (shows neutral "Submitted")
    end

    Proctor->>SPA: Open Results & review
    SPA->>API: GET /api/rooms/{roomId}/attempts
    API-->>SPA: Full AttemptResponses (scores, avg finish time, flags, reflections, AI notes)
    opt Essay Question Grading
        Proctor->>API: PATCH /api/attempts/{attemptId}/answers/{answerId}/grade
        API->>DB: Update Answer.correct + manuallyGraded & recalculate Attempt.score
    end
    opt Reopen for One Student or All Students
        Proctor->>API: PATCH /api/attempts/{attemptId}/reopen OR PATCH /api/quizzes/{quizId}/retake
        API->>DB: Update Attempt.reopenAllowed or Quiz.allowRetake
    end
    Proctor->>API: PATCH /api/attempts/{attemptId}/triage (Approve -> VERIFIED or Flag -> NEEDS_WATCHING)
    API->>DB: Update Attempt triageStatus & internal proctorNote
```
