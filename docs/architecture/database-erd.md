# Database Entity-Relationship Diagram (ERD)

All tables reside in **Supabase PostgreSQL** and are managed automatically from JPA `@Entity` definitions by Hibernate (`spring.jpa.hibernate.ddl-auto: update`), complemented by idempotent startup migrations in `QuizSchemaMigrator`.

```mermaid
erDiagram
    USERS ||--o{ REFRESH_TOKENS : "has"
    USERS ||--o{ ROOMS : "creates as PROCTOR"
    USERS ||--o{ ROOM_MEMBERS : "joins as TEST_TAKER"
    ROOMS ||--o{ ROOM_MEMBERS : "has members"
    ROOMS ||--o{ MATERIALS : "contains"
    USERS ||--o{ MATERIALS : "uploads"
    ROOMS ||--o{ QUIZZES : "owns"
    MATERIALS ||--o{ QUIZZES : "primary source (nullable)"
    QUIZZES ||--o{ QUIZ_REFERENCE_MATERIALS : "grounded in"
    MATERIALS ||--o{ QUIZ_REFERENCE_MATERIALS : "referenced by"
    USERS ||--o{ QUIZZES : "authors"
    QUIZZES ||--o{ QUESTIONS : "includes"
    QUIZZES ||--o{ EXAM_PROGRESS : "in-progress draft"
    USERS ||--o{ EXAM_PROGRESS : "saves progress"
    QUIZZES ||--o{ ATTEMPTS : "taken in"
    USERS ||--o{ ATTEMPTS : "submits"
    ATTEMPTS ||--o{ ATTEMPT_ANSWERS : "records"
    QUESTIONS ||--o{ ATTEMPT_ANSWERS : "answered in"
    ATTEMPTS ||--o{ MICRO_DEFENSES : "tracks reflections"
    ATTEMPT_ANSWERS ||--o| MICRO_DEFENSES : "verified via reflection"

    USERS {
        bigint id PK
        string first_name
        string last_name
        string email UK
        string password_hash
        string role "USER"
        boolean email_notifications_enabled
        boolean email_verified
        string email_verification_token_hash
        timestamp email_verification_expires_at
        timestamp email_verification_sent_at
        timestamp privacy_consent_at
        timestamp created_at
    }

    REFRESH_TOKENS {
        bigint id PK
        bigint user_id FK
        string token_hash UK
        timestamp expires_at
        boolean revoked
        timestamp created_at
    }

    ROOMS {
        bigint id PK
        string title
        text description
        string join_code UK "6-char code"
        bigint proctor_id FK
        timestamp created_at
    }

    ROOM_MEMBERS {
        bigint id PK
        bigint room_id FK
        bigint user_id FK
        timestamp joined_at
    }

    MATERIALS {
        bigint id PK
        bigint room_id FK
        bigint uploaded_by FK
        string original_filename
        string storage_key UK
        string content_type "application/pdf | text/plain"
        bigint file_size
        string status "QUEUED | PROCESSING | COMPLETED | FAILED"
        text extracted_text
        timestamp created_at
        timestamp updated_at
    }

    QUIZZES {
        bigint id PK
        bigint room_id FK
        bigint material_id FK "nullable for ungrounded manual exams"
        bigint created_by FK
        string title
        text description
        string difficulty "EASY | MEDIUM | HARD"
        string grounding_mode "GROUNDED | UNGROUNDED"
        int time_limit_minutes
        boolean published
        boolean allow_retake "exam-wide reopen toggle"
        timestamp deadline_at "nullable"
        timestamp created_at
        timestamp updated_at
    }

    QUIZ_REFERENCE_MATERIALS {
        bigint quiz_id FK
        bigint material_id FK
    }

    QUESTIONS {
        bigint id PK
        bigint quiz_id FK
        int question_order
        string question_type "MULTIPLE_CHOICE | IDENTIFICATION | ESSAY"
        text question_text
        text option_a "nullable (MCQ only)"
        text option_b "nullable (MCQ only)"
        text option_c "nullable (MCQ only)"
        text option_d "nullable (MCQ only)"
        string correct_option "A-D nullable (MCQ only)"
        text correct_answer "JSON accepted answers (ID) or rubric (Essay)"
        boolean case_sensitive "Identification matching mode"
        text explanation
        string difficulty "EASY | MEDIUM | HARD"
        int expected_time_seconds
    }

    EXAM_PROGRESS {
        bigint id PK
        bigint quiz_id FK
        bigint test_taker_id FK
        int current_index
        int remaining_seconds
        text answers_json
        text time_spent_json
        text tab_switches_json
        text marked_for_review_json
        timestamp updated_at
    }

    ATTEMPTS {
        bigint id PK
        bigint quiz_id FK
        bigint test_taker_id FK
        int score
        int total_questions
        int total_tab_switches
        int total_time_seconds
        int answered_questions_count
        double average_finish_time_seconds
        string triage_status "VERIFIED | NEEDS_WATCHING (proctor-only)"
        boolean proctor_approved "proctor-only"
        text proctor_note "proctor-only internal note"
        boolean reopen_allowed "per-student retake unlock"
        timestamp submitted_at
    }

    ATTEMPT_ANSWERS {
        bigint id PK
        bigint attempt_id FK
        bigint question_id FK
        string selected_option "A-D (MCQ)"
        text answer_text "Identification or Essay response"
        boolean correct
        boolean manually_graded "Proctor grading flag for Essay"
        int time_spent_seconds
        int tab_switches
        boolean flagged "proctor-only"
        string flag_reason "SPEED_ANOMALY | TAB_SWITCH (proctor-only)"
    }

    MICRO_DEFENSES {
        bigint id PK
        bigint attempt_id FK
        bigint attempt_answer_id FK
        text reflection_prompt
        int expected_time_seconds "150s default"
        text reflection_text
        int time_taken_seconds
        boolean ai_flagged_implausible "proctor-only"
        text ai_analysis "proctor-only"
        timestamp submitted_at
    }
```
