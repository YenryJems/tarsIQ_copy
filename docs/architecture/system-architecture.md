# System Architecture

## Overview

**tarsIQ** is a room-based AI & manual assessment platform with silent behavioral telemetry and human-in-the-loop Proctor review, built as a clean client-server monorepo:

- **Frontend (`frontend/`)**: React 19 SPA (Vite, JavaScript) styled with **Tailwind CSS v4** and `lucide-react`, using React Router 7, a centralized native `fetch` client (`frontend/src/lib/httpClient.js`), TanStack Query v5, and Recharts. Includes locked exam mode (copy/cut/paste/context-menu disabled), periodic auto-save with local crash recovery, and silent per-question timing + tab-switch telemetry.
- **Backend (`backend/`)**: Spring Boot 4.1 REST API (Java 25, Maven) organized into modular feature packages (`auth/`, `room/`, `material/`, `quiz/`, `attempt/`, `ai/`, `common/`, `config/`) with stateless JWT + `HttpOnly` rotating refresh cookie security and room-scoped `PROCTOR` vs. `TEST_TAKER` authorization.
- **Database**: Hosted **Supabase PostgreSQL** connected over JDBC (Session Pooler + SSL), with schema tables managed by Hibernate (`ddl-auto: update`) and idempotent startup column migrations in `QuizSchemaMigrator`.
- **AI & Document Extraction**: Apache Tika extracts plain text from uploaded syllabi/PDF/TXT files immediately on upload; `OpenAiChatClient` calls an OpenAI-compatible LLM endpoint (Gemini / OpenAI, with fallback models and retry handling) powering `QuizAiGenerator` (direct grounded quiz generation) and `MicroDefenseAiEvaluator` (ungraded **Concept Reflection** plausibility evaluation).

## High-Level Component Diagram

```mermaid
flowchart TB
    subgraph Client["Frontend SPA (React 19 + Vite + Tailwind CSS v4)"]
        Dash["Unified Rooms Dashboard (Create Room / Join with Code)"]
        ProctorUI["Proctor Workspace (Materials, Exam Studio, Review & Publish, Results & review)"]
        TakerUI["Test Taker Workspace (Room Overview, Study Materials, Auto-Saved Locked Exam, Concept Reflection)"]
        Http["Centralized fetch Client (src/lib/httpClient.js — In-Memory JWT + Auto-Refresh)"]
    end

    subgraph Server["Backend Modular Monolith (Spring Boot 4.1 / Java 25)"]
        Sec["Security Layer (JwtAuthFilter, JwtService, RefreshTokenService)"]
        Ctrl["REST Controllers (Auth, Room, Material, Quiz, Attempt)"]
        Svc["Feature Services (Auth, Room, Material, Quiz, Attempt, ExamProgress)"]
        Tika["DocumentExtractionService (Apache Tika)"]
        AI["AI Layer (OpenAiChatClient, QuizAiGenerator, MicroDefenseAiEvaluator)"]
        Repo["Spring Data JPA Repositories"]
    end

    subgraph Data["Persistence & External Services"]
        PG[("Supabase PostgreSQL\n(users, refresh_tokens, rooms, room_members, materials,\nquizzes, quiz_reference_materials, questions,\nexam_progress, attempts, attempt_answers, micro_defenses)")]
        FS[("Local File Storage\n(Uploaded Syllabi / PDF / TXT)")]
        LLM["LLM Provider\n(Gemini / OpenAI-Compatible API)"]
    end

    Dash --> Http
    ProctorUI --> Http
    TakerUI --> Http
    Http <-->|"HTTPS JSON + HttpOnly Refresh Cookie"| Sec
    Sec --> Ctrl
    Ctrl --> Svc
    Svc --> Tika
    Svc --> AI
    Svc --> Repo
    Tika --> FS
    Repo <--> PG
    AI <--> LLM
```

## Backend Feature Packages (`edu.citu.tarsiq`)

| Package | Responsibility |
| --- | --- |
| `auth/` | Registration, email verification, login, JWT + rotating `HttpOnly` refresh cookies (`AuthController`, `AuthService`, `UserAccountService`, `security/`, `entity/`, `dto/`, `repository/`) |
| `room/` | Room creation/configuration, 6-character join codes, room-scoped `PROCTOR` vs. `TEST_TAKER` access guard (`RoomController`, `RoomService`, `RoomAccessGuard`, `entity/`, `dto/`, `repository/`) |
| `material/` | Study material upload, `MaterialFileValidator`, `LocalMaterialStorageService`, Apache Tika text extraction (`MaterialController`, `MaterialService`, `DocumentExtractionService`) |
| `quiz/` | AI & manual multi-type quiz authoring (`MULTIPLE_CHOICE`, `IDENTIFICATION`, `ESSAY`), `GroundingMode` & reference materials, deadlines, exam-wide reopen, `QuestionAnswerCodec`, `QuizSchemaMigrator` |
| `attempt/` | Auto-saved `ExamProgress` (`GET/PUT /progress`), locked exam submission & grading, `AnomalyEvaluator`, ungraded Concept Reflection (`MicroDefense`), `AttemptMapper` (role-scoped telemetry redaction), Proctor triage, manual essay grading, per-student reopen, delete-to-retake |
| `ai/` | `OpenAiChatClient` — Gemini/OpenAI-compatible REST wrapper with fallback chain, retry logic, and defensive JSON parsing |
| `common/` | Shared exceptions (`GlobalExceptionHandler`), email delivery (`EmailService`), and shared utilities |
| `config/` | `SecurityConfig`, `CorsConfig`, `ApiRateLimitFilter`, `RequestLoggingFilter`, `TarsIQProperties` |
