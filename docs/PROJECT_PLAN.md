# tarsIQ – Project Plan & System Specification

> **Smarter quizzes. Fairer results. Lasting knowledge.**
> Room-Based AI & Manual Assessment, Auto-Saved Locked Exams, Behavioral Telemetry, and Silent AI Micro-Defense (Concept Reflection).

---

## 1. Core Philosophy & Problem Statement

Online and digital assessments suffer from two major fairness problems:
1. **Misaligned or ungrounded questions:** Exams often drift away from the actual syllabi, PDFs, or lecture notes shared with test takers without clearly disclosing that gap.
2. **Cheating vs. unfair false accusations:** Test takers may switch tabs, look up answers, or paste AI-generated responses at superhuman speeds. Traditional proctoring tools either ignore these signals or automatically penalize students without verifying whether they actually understand the concept.

**tarsIQ** solves both problems by:
- Making **AI solely responsible for determining material grounding** (`GROUNDED` vs. `UNGROUNDED`): Proctors attach up to 3 room materials via a scalable searchable picker, and the AI automatically cross-checks every question before publishing (marking unverified or mismatched exams as **Not grounded in room materials** so Test Takers are always warned accurately).
- Supporting **AI Micro-Defense (Concept Reflection)** — a strictly **ungraded** post-exam conceptual check-in paired with **Human-in-the-Loop Proctor Triage** (`VERIFIED` vs. `NEEDS_WATCHING`) inside **`Results & review`**.
- Keeping integrity flags **silent on the Test Taker side**: Test Takers never see whether they are flagged, `Needs watching`, or under Proctor review (both UI and API responses redact telemetry/triage fields), while neutral Concept Reflection prompts still give Proctors rich conceptual context without tipping off flagged students.

---

## 2. Application Concept & User Flow

### A. General Registration & Room-Scoped Roles
- **No role at registration:** Every user registers a single general account (`firstName`, `lastName`, `email`, `password`) with email verification.
- **Unified Rooms Dashboard (`/dashboard`):** Shows all rooms the user created (**Rooms I Proctor**) and all rooms the user joined (**Rooms I Joined**).
- **Dual-Role Flexibility:**
  - **Create a Room → Proctor:** Becomes the **Proctor** of that room with a unique 6-character **Join Code** and configurable room settings (`PATCH /api/rooms/{roomId}`).
  - **Join via Code → Test Taker:** Enters a room's join code to become a **Test Taker** in that room.
  - A single user can be a Proctor in their own rooms and a Test Taker in rooms created by others.

### B. Proctor Workspace & Human-in-the-Loop Authoring
Inside a room where the user is the **Proctor**:
1. **Upload Study Materials:** Upload syllabi, PDFs, or text notes. Apache Tika extracts plain text immediately on upload.
2. **Exam Studio (Unified AI Generation & Manual Builder):**
   - **Unified Top AI Question Generator (Scalable Picker, Max 3 Materials, 3 Deliverables):** Connects up to **3 room materials** via a searchable, scrollable `MaterialPicker` popover with compact removable chips (built to scale cleanly for rooms with dozens of files; PDFs, slides, diagram images, or text files read directly via multimodal Gemini + best-effort Apache Tika) and provides 3 dedicated deliverables — **Multiple Choice**, **Identification** (with accepted answer variants), and **Essay** (with Proctor grading rubric) — appending generated items directly into the active Create or Review & Edit exam draft.
   - **Manual Exam Builder & Review/Edit:** Supports mixing **Multiple Choice (`MULTIPLE_CHOICE`)**, **Identification (`IDENTIFICATION`)**, and **Essay Question (`ESSAY`)** items in the same unified workspace.
   - **AI-Only Material Grounding Authority:** Proctors never manually toggle `GROUNDED` vs. `UNGROUNDED`. Instead, `QuizGroundingChecker` (`POST /api/quizzes/{quizId}/check-grounding`) runs automatically on publish (and on-demand in Review & Edit): an exam is marked `GROUNDED` **only** when room materials are attached and AI verifies every question against them; otherwise it is automatically marked `UNGROUNDED`, displaying a mandatory warning checkbox to Test Takers before starting.
   - **Deadlines, Single-Attempt Defaults & Double-Click Deletion:** Proctors configure optional submission deadlines (`deadlineAt`), time limits (`timeLimitMinutes`), single-attempt defaults (`allowRetake = false`), and double-click permanent exam deletion.
3. **`Results & review` (Proctor Triage, Essay Grading & Reopening):**
   - Two-level drill-down: **All Room Exams** → **Student Score, Timing, Reopen & Flag Table** → **Clickable Flag Review Modal**.
   - Displays persisted `totalTimeSeconds`, `answeredQuestionsCount`, and item-adjusted `averageFinishTimeSeconds` (based on submitted/answered items so partial early submissions still expose abnormal speed).
   - Proctor grades **Essay questions** (`Mark correct` / `Mark incorrect`, recalculating score), reviews ungraded **Concept Reflection** check-ins and AI plausibility notes, approves (`VERIFIED`) or flags (`NEEDS_WATCHING`) with internal notes, and reopens exams either **for a specific student** (`reopenAllowed`) or **for all students** (`allowRetake`).

### C. Test Taker Workspace, Auto-Saved Locked Exams & Completed Tab
Inside a room where the user is a **Test Taker**:
1. **Unified Room Overview & Performance:** View available exams, completed scores, timing averages, and study materials in one place without ever seeing integrity flags or triage notes.
2. **Available vs. Completed Exam Tabs:** Submitted exams move to the **Completed** tab. If reopened (for that student specifically or for all students) and before the deadline, the Test Taker may **Delete attempt & retake** after confirming a two-step precaution modal.
3. **Ungrounded Exam Warning:** Before starting an `UNGROUNDED` exam, Test Takers see a clear badge on the exam card and must acknowledge an explicit warning checkbox on the consent screen.
4. **Locked Exam UI & Auto-Saved Progress:**
   - **Copy, cut, paste, and right-click are disabled** everywhere; text selection is disabled on prompts while typing/cursor editing works smoothly inside Identification inputs and Essay textareas.
   - **Saved Exam Progress (`ExamProgress`):** Answers, current question, review bookmarks, remaining timer, and telemetry counters auto-save periodically to the server (`PUT /api/quizzes/{quizId}/progress`, every 15s + debounced on edits) with an instant `localStorage` crash backup (never storing auth tokens or answer keys). Reloading or reconnecting restores the latest progress seamlessly and clears it upon final submission.
   - Tracks per-question `timeSpentSeconds` and `tabSwitches` silently in the background.

### D. AI Micro-Defense — Ungraded **Concept Reflection** (Distinct from Graded Essay Questions)
To avoid any naming ambiguity:
- **Essay Question (`QuestionType.ESSAY`)** = a graded exam question authored by the Proctor that counts toward the student's score.
- **Concept Reflection (`MicroDefense`)** = a strictly **ungraded** post-exam reasoning follow-up that **never** changes the numeric score.

Flow:
1. **Silent Anomaly Tagging:** On submission, `AnomalyEvaluator` tags any answer whose `timeSpentSeconds` is suspiciously fast relative to `expectedTimeSeconds` or has `tabSwitches > 0`.
2. **Neutral Concept Reflection Follow-Up:** For tagged items (up to 2 per attempt), `MicroDefenseAiEvaluator` generates a neutral conceptual reflection prompt (`reflectionPrompt`). Test Takers see calm, neutral **Concept Reflection** wording with zero warning colors or mention of flags.
3. **Time & Plausibility Analysis (Proctor-Only):** When the reflection (`reflectionText`) is submitted, the AI evaluates conceptual understanding and composition speed (`timeTakenSeconds` vs. `expectedTimeSeconds` + WPM).
4. **Silent Flagging & Human Proctor Triage:** All `triageStatus`, `proctorApproved`, `proctorNote`, `flagged`, `flagReason`, `tabSwitches`, `aiFlaggedImplausible`, and `aiAnalysis` fields are **redacted from Test Taker API responses and UI**. Proctors inspect the full telemetry and reflections in **`Results & review`** and make the final `VERIFIED` / `NEEDS_WATCHING` decision.

---

## 3. Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19 (Vite, JavaScript), Tailwind CSS v4, `lucide-react`, React Router 7, native `fetch` via `frontend/src/lib/httpClient.js`, TanStack Query v5, Recharts, Vitest + React Testing Library |
| **Backend** | Java 25, Spring Boot 4.1 (Maven Wrapper), Spring Security (Stateless JWT + `HttpOnly` Refresh Cookie), Spring Data JPA (Hibernate `ddl-auto: update` + `QuizSchemaMigrator`), Spring Validation, Spring Mail, Lombok |
| **Database** | Supabase (Hosted PostgreSQL, Session Pooler + SSL) |
| **AI & Text Extraction** | Apache Tika (`spring-ai-tika-document-reader`) + `RestClient` calling Gemini / OpenAI `/chat/completions` (with model fallback & retry resilience) |

---

## 4. Implementation Milestones

### Completed
- [x] **General Account Auth & Email Verification:** Single `USER` role registration, email verification links, Login, rotating `HttpOnly` Refresh Cookie, Logout, `/me`.
- [x] **Room System (`PROCTOR` & `TEST_TAKER`):** Create/Join room via 6-char `joinCode`, unified `/dashboard`, room configuration settings persisted to Supabase (`PATCH /api/rooms/{roomId}`).
- [x] **Direct Material Upload & AI Quiz Generation:** Upload PDF/TXT → Apache Tika extraction → LLM generates grounded MCQs with `expectedTimeSeconds` and fallback model resilience.
- [x] **Step A — Test Taker Material Reader, Manual Multi-Type Builder & Review/Publish Editor:** Study material reader, Manual Exam Builder + Editor supporting `MULTIPLE_CHOICE`, `IDENTIFICATION` (multiple explicit accepted answer cases + case-sensitivity), and Proctor-checked `ESSAY` items, plus deadlines (`deadlineAt`) and Grounded/Ungrounded material selection.
- [x] **Step B — Locked Timed Assessment, Auto-Saved Progress & Telemetry:** Anti-cheat exam locking, per-question timing & tab-switch telemetry, periodic server + local auto-save (`GET/PUT /api/quizzes/{quizId}/progress`) with crash/disconnect recovery, Test Taker `Available` vs. `Completed` tabs, and two-step precaution Delete-to-Retake modal.
- [x] **Step C — Silent Flagging, Concept Reflection (AI Micro-Defense) & Proctor `Results & review`:** Ungraded Concept Reflection follow-up, AI time/WPM plausibility analysis, Test Taker API & UI flag redaction, Proctor `Results & review` drill-down with saved item-adjusted `averageFinishTimeSeconds`, manual Essay grading, and per-student + all-student reopening.

### Roadmap Milestones (Upcoming Batches)
- [x] **M1 — Question-to-Material Grounding Cross-Check:**
  - Implemented `QuizGroundingChecker` (`POST /api/quizzes/{quizId}/check-grounding`) with multimodal PDF/image + text verification, persisting per-question `grounding_status` (`GROUNDED` | `UNGROUNDED` | `UNCHECKED`) and Proctor-only `grounding_note`. AI solely determines `GROUNDED` vs. `UNGROUNDED` automatically on publish (no manual Proctor override).
- [x] **M2 — Email-Verified Profile, Account Settings & Password Recovery:**
  - Implemented backend `PUT /api/auth/profile` + `POST /api/auth/confirm-profile-change` (staging pending changes and emailing a 30-minute SHA-256 verification link before committing to Supabase), `POST /api/auth/change-password`, and real `POST /api/auth/forgot-password` + `POST /api/auth/reset-password` with branded HTML emails and refresh-token revocation.
  - Wired [ProfileSettingsPage.jsx](file:///c:/School%202026%20-%202027/tarsIQ/frontend/src/features/settings/pages/ProfileSettingsPage.jsx), `ForgotPasswordPage.jsx`, and `ResetPasswordPage.jsx` directly to the live backend endpoints (removing placeholder/preview fallbacks).
- [x] **Practice Studio — Persistent, AI-Editable Study Guides:**
  - Persisted per-user room study guides (`study_guides` table) with `GET/POST /api/rooms/{roomId}/study-guides`, AI revision (`POST /api/study-guides/{guideId}/ai-edit`), and owner-only `DELETE /api/study-guides/{guideId}`.
  - Minimalistic generator bar, saved study guides list, inline AI edit bar with quick presets, and 2-step click delete confirmation.
- [ ] **M3 — Remaining Live Proctor Analytics & Charts:**
  - Replace remaining mock Proctor analytics (`PROCTOR_INSIGHTS_MOCK`, `enrichRoomMembers`, and `ANA-01` Time vs. Difficulty anomaly chart) with real aggregated Supabase attempt and timing telemetry endpoints (Test Taker live scores and Recharts **Accuracy over time** chart are already live).
- [ ] **M4 — AI-Assisted Essay Grading:**
  - Add optional LLM rubric-alignment & score suggestions for Proctor-checked `ESSAY` responses inside **`Results & review`**, preserving human Proctor approval as the final grade.
- [ ] **M5 — Native PPTX Viewer & Cloud Storage Upgrade:**
  - Native PDF, Image (`PNG`/`JPG`), and Text viewing is already live via `MaterialReaderPanel` (`GET /api/materials/{id}/file`). Remaining scope: add PPTX preview support and migrate local disk storage to Supabase Storage signed URLs if deploying multi-instance.
