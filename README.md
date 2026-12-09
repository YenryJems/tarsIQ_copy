# tarsIQ

> **Smarter quizzes. Fairer results. Lasting knowledge.**
> Room-Based AI & Manual Assessment, Auto-Saved Locked Exams, Behavioral Telemetry, and Silent AI Micro-Defense (Concept Reflection).

## Overview

**tarsIQ** ensures every test taker is graded fairly on their true understanding through room-based assessments, multimodal AI & manual exam authoring, AI-verified material grounding, auto-saved locked assessments, and **AI Micro-Defense (Concept Reflection)** with a human Proctor in the loop:

1. **General Account & Room-Scoped Roles (`PROCTOR` & `TEST_TAKER`):**
   - Users register a single general account (verified via email) with no global role required at sign-up.
   - Any user can **Create a Room** (becoming the **Proctor** with an auto-generated 6-character join code) or **Join a Room** via code or invite link (becoming a **Test Taker**). The same user can be a Proctor in one room and a Test Taker in another.
2. **Study Materials & Native Material Reader:**
   - File-first uploads (`PDF`, `TXT`, `PNG`, `JPG`) store the original file alongside best-effort Apache Tika text extraction so image-only PDFs and slide decks work seamlessly.
   - Built-in **Native PDF, Image & Text Reader** (`GET /api/materials/{id}/file`), double-click permanent deletion, and a scalable searchable **`MaterialPicker`** popover with removable chips.
3. **Unified Proctor Exam Studio & AI-Only Grounding Authority:**
   - Clean horizontal-bar room exam list with double-click permanent exam deletion and a unified **Create Exam** / **Review & Edit** workspace.
   - **Multimodal AI Question Generator (Up to 3 Materials, 3 Deliverables):** Reads full uploaded PDFs, diagrams, and images directly via Gemini `inline_data` + Tika text and generates **Multiple Choice**, **Identification** (multiple accepted answers + case-sensitivity), or **Essay** (with Proctor grading rubric) items with AI-estimated `expectedTimeSeconds`.
   - **AI-Only Material Grounding (`QuizGroundingChecker`):** Proctors attach up to 3 room materials and never manually override grounding; AI automatically verifies every question on publish (`POST /api/quizzes/{quizId}/check-grounding`) and marks unverified or mismatched exams as **Not grounded in room materials** so Test Takers see a mandatory consent warning before starting.
   - Supports optional deadlines (`deadlineAt`), inline deadline updates, time limits (`timeLimitMinutes`), and single-attempt defaults (`allowRetake = false`).
4. **Test Taker Workspace, Practice Studio & Auto-Saved Locked Exams:**
   - **Room Overview & Practice Studio:** Live completed scores, chronological Recharts **Accuracy over time** trend chart, **Available** vs. **Completed** exam tabs (with two-step precaution Delete-to-Retake when reopened), and an **AI Study Guide** (`POST /api/rooms/{roomId}/study-guide`) with interactive checklists and self-check items.
   - **Locked Timed Assessment:** Opens in a dedicated exam tab with an **exclusive fullscreen cover screen**, disabled copy/cut/paste/right-click, and periodic server + `localStorage` auto-saved progress (`GET/PUT /api/quizzes/{quizId}/progress`) for seamless crash/reload recovery.
5. **Silent Integrity Telemetry, Concept Reflection & Proctor `Results & review`:**
   - Silent per-question `timeSpentSeconds`, `tabSwitches`, and `FULLSCREEN_EXIT` telemetry paired with **MNAR-aware anomaly detection**; Test Takers never see flags, triage statuses, or internal Proctor notes (redacted in both UI and API responses).
   - Flagged items trigger a neutral, strictly **ungraded Concept Reflection** follow-up (`MicroDefense`) with AI time/WPM plausibility analysis that never alters the numeric score.
   - Inside **`Results & review`**, Proctors click minimalist horizontal student attempt bars to open the spacious right-side **`AttemptReviewDrawer`**, inspect timing/telemetry/reflections, grade Essay responses manually, triage attempts (`VERIFIED` vs. `NEEDS_WATCHING`), reopen exams for **one student** (preserving progress) or **all students**, and double-click delete student attempt data.

---

## Project Board & Documentation

- **Trello Delivery Board:** [🧩 Delivery Board: Auth, RAG, Telemetry & Defense](https://trello.com/b/Diwym0JR)
- **System Spec & Roadmap:** [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md)
- **Authentication Spec:** [docs/api/AUTHENTICATION.md](docs/api/AUTHENTICATION.md)
- **Supabase Integration Guide:** [docs/SUPABASE_INTEGRATION.md](docs/SUPABASE_INTEGRATION.md)
- **Architecture Diagrams:** [docs/architecture/](docs/architecture/)

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19 (Vite, JavaScript), Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, React Router 7, native `fetch` (`src/lib/httpClient.js`), TanStack Query v5, Recharts, Vitest & React Testing Library |
| **Backend** | Java 25 (LTS), Spring Boot 4.1 (Maven Wrapper), Spring Security (Stateless JWT + `HttpOnly` Refresh Cookie), Spring Data JPA (Hibernate `ddl-auto: update` + `QuizSchemaMigrator`), Spring Validation, Spring Mail, Spring Boot Actuator, Lombok |
| **Database** | Supabase (Hosted PostgreSQL via Session Pooler JDBC + SSL) |
| **AI & Document Extraction** | Apache Tika (`spring-ai-tika-document-reader`) + Multimodal Gemini (`inline_data`) / OpenAI-compatible `RestClient` with model fallback & retry |
| **CI/CD** | GitHub Actions (`ci.yml`) |

---

## Monorepo Directory Structure

```text
tarsIQ/
├── README.md
├── CONTRIBUTING.md
├── package.json                      # convenience scripts forwarding to frontend/
├── .env.example                      # Supabase & AI env template
│
├── .github/workflows/ci.yml          # backend + frontend build & test CI
│
├── docs/
│   ├── PROJECT_PLAN.md               # system concept, architecture & roadmap
│   ├── SUPABASE_INTEGRATION.md       # Supabase PostgreSQL setup guide
│   ├── api/AUTHENTICATION.md         # JWT + HttpOnly refresh cookie auth spec
│   └── architecture/                 # system architecture, ERD, class, sequence & use-case diagrams
│
├── backend/                          # Spring Boot REST API (Java 25, Maven)
│   ├── pom.xml
│   ├── mvnw / mvnw.cmd               # Maven wrapper
│   ├── run-supabase.ps1              # loads backend/.env & runs with supabase profile
│   ├── .env.example
│   └── src/
│       ├── main/
│       │   ├── java/edu/citu/tarsiq/
│       │   │   ├── TarsIQApplication.java
│       │   │   ├── auth/             # AuthController, AuthService, email verification, JWT/Refresh security
│       │   │   ├── room/             # RoomController, RoomService, RoomAccessGuard, Room/RoomMember entities
│       │   │   ├── material/         # MaterialController, MaterialService, Tika extraction, local file storage
│       │   │   ├── quiz/             # QuizController, QuizService, QuizAiGenerator, QuestionAnswerCodec, QuizSchemaMigrator
│       │   │   ├── attempt/          # AttemptController, AttemptService, ExamProgress, AnomalyEvaluator, MicroDefenseAiEvaluator
│       │   │   ├── ai/               # OpenAiChatClient (Gemini/OpenAI-compatible client with fallback & retry)
│       │   │   ├── common/           # GlobalExceptionHandler, EmailService, shared exceptions
│       │   │   └── config/           # SecurityConfig, CorsConfig, ApiRateLimitFilter, RequestLoggingFilter
│       │   └── resources/
│       │       ├── application.yml
│       │       ├── application-dev.yml
│       │       ├── application-supabase.yml
│       │       ├── application-test.yml
│       │       └── application-prod.yml
│       └── test/java/edu/citu/tarsiq/
│
└── frontend/                         # React SPA (Vite + Tailwind CSS v4)
    ├── package.json
    ├── vite.config.js                # Vite + @tailwindcss/vite + /api proxy
    ├── .env.example
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── index.css                 # Tailwind CSS v4 entry & theme tokens
        ├── lib/                      # httpClient.js (native fetch + auto-refresh) & in-memory accessToken.js
        ├── app/                      # layouts, HomePage, routes
        ├── components/               # BrandMark + shared Tailwind UI components
        ├── features/                 # auth, rooms, materials, quizzes, attempts, notifications, settings
        └── tests/                    # Vitest + React Testing Library
```

---

## Getting Started

### 1. Prerequisites
- **JDK 25** (Temurin LTS)
- **Node.js 22+** and **npm**
- A **Supabase** project (PostgreSQL Session Pooler connection string)
- A **Gemini** or **OpenAI** API key

### 2. Configure `backend/.env`
Copy `backend/.env.example` to `backend/.env` (git-ignored) and fill in your Supabase Session Pooler credentials and LLM API key:

```env
SPRING_PROFILES_ACTIVE=supabase
DB_URL=jdbc:postgresql://aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require
DB_USER=postgres.<your-project-ref>
DB_PASSWORD=<your-database-password>

JWT_SECRET=replace-with-at-least-32-random-characters
REFRESH_COOKIE_SECURE=false

OPENAI_API_KEY=<your-gemini-or-openai-api-key>
OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
OPENAI_MODEL=gemini-3.5-flash-lite

CORS_ALLOWED_ORIGINS=http://localhost:5173
MAIL_CONSOLE_MODE=true
```

### 3. Run the Backend (`http://localhost:8080`)
```powershell
powershell -ExecutionPolicy Bypass -File .\backend\run-supabase.ps1
```
On Linux or macOS, run the Maven wrapper from `backend/` so Spring Boot loads `backend/.env`:
```bash
cd backend
./mvnw spring-boot:run
```
Hibernate (`ddl-auto: update`) and `QuizSchemaMigrator` automatically create and migrate PostgreSQL tables in Supabase on startup.
- **Health Check:** `http://localhost:8080/actuator/health`

### 4. Run the Frontend (`http://localhost:5173`)
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

---

## Running Tests

Current verified suite: **104** backend JUnit tests, **83** frontend Vitest tests (`19` test files), ESLint (`0` errors), and Vite production build.

```powershell
# Backend unit tests
cd backend
.\mvnw.cmd test

# Frontend lint, tests & production build
cd frontend
npm.cmd run lint
npm.cmd test -- --run
npm.cmd run build
```
