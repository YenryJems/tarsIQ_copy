# tarsIQ – MoSCoW Requirements

> Source: [Google Doc — MoSCoW Requirements](https://docs.google.com/document/d/1slpSODWhJ0j2Z3L5oNrwYUrQo-QYKxpTi3Hmy9UKDb4/edit?tab=t.0#heading=h.2ojz6ry7u430)  
> Synced with live `tarsIQ` codebase and [docs/PROJECT_PLAN.md](PROJECT_PLAN.md).

---

## 1. Must-Have Requirements (Core MVP)

*Essential features required for tarsIQ's core room-based AI assessment and fairness loop.*

| # | Requirement | Status | Implemented Screen / Route |
| :---: | :--- | :--- | :--- |
| **M1** | **General User Registration, Email Verification & Login** (JWT + `HttpOnly` refresh cookie, no fixed global role) | Implemented (UI + Backend) | `/register` (`RegisterPage.jsx`), `/verify-account` (`VerifyAccountPage.jsx`), `/login` (`LoginPage.jsx`) |
| **M2** | **Unified Rooms Dashboard & Room-Scoped Roles** (`PROCTOR` for created rooms, `TEST_TAKER` for joined rooms) | Implemented (UI + Backend) | `/dashboard` (`RoomsDashboardPage.jsx`) |
| **M3** | **Create Room (Auto-generated 6-Char Join Code) & Join Room via Code / Invite Link** | Implemented (UI + Backend) | `/rooms/new` (`CreateRoomPage.jsx`), `/rooms/join` (`JoinRoomPage.jsx`), `/dashboard` |
| **M4** | **Study Material Upload, Multimodal Storage & Best-Effort Text Extraction** (`PDF`, `TXT`, `PNG`, `JPG` via Apache Tika + binary storage + 2-step delete) | Implemented (UI + Backend) | `/rooms/:roomId` → Proctor **Materials** tab (`ProctorMaterialsTab.jsx`) |
| **M5** | **Direct Multimodal AI Question Generation & AI-Only Material Grounding** (Up to 3 room materials via searchable `MaterialPicker`; MCQ, Identification & Essay deliverables; automatic `QuizGroundingChecker`) | Implemented (UI + Backend) | `/rooms/:roomId` → Proctor **Exam Studio** (`AiQuizStudioTab.jsx`, `AiQuestionAssistPanel.jsx`, `ManualQuizBuilder.jsx`) |
| **M6** | **Exam Review/Edit, Publish/Unpublish & Delete Control** (Unified Create & Review/Edit workspace; AI-determined grounding verdict; Test Taker sees published exams & ungrounded consent warning) | Implemented (UI + Backend) | `/rooms/:roomId` → Proctor **Exam Studio** (`ReviewPublishEditor.jsx`, `PublishSummarySidebar.jsx`) |
| **M7** | **Locked Timed Assessment, Auto-Saved Progress & Anti-Cheat Telemetry** (Dedicated exam tab, exclusive fullscreen cover screen, copy/cut/paste/right-click lock, auto-saved `ExamProgress`, per-question time, `tabSwitches`, `FULLSCREEN_EXIT` & MNAR anomaly detection) | Implemented (UI + Backend) | `/rooms/:roomId/exams/:quizId/consent` (`ExamConsentPage.jsx`), `/rooms/:roomId/exams/:quizId/take` (`TimedAssessmentPage.jsx`, `AttemptController.java`) |
| **M8** | **AI Micro-Defense — Ungraded Concept Reflection** (Auto-triggered neutral conceptual follow-up + AI time/WPM plausibility analysis; never alters numeric score) | Implemented (UI + Backend) | `MicroDefenseView.jsx`, `AttemptController.java`, `MicroDefenseAiEvaluator.java` |
| **M9** | **Proctor `Results & review` Triage (`VERIFIED` vs. `NEEDS_WATCHING`)** (Clickable horizontal student attempt bars, right-side `AttemptReviewDrawer`, manual Essay grading, per-student/all-student reopen, inline deadlines & 2-step delete) | Implemented (UI + Backend) | `/rooms/:roomId` → Proctor **Results & review** tab (`ProctorTriageTab.jsx`, `AttemptReviewDrawer.jsx`) |

---

## 2. Should-Have Requirements (Important for Completeness & Usability)

*High-value features that complete the user experience, account security, and human-in-the-loop authoring.*

| # | Requirement | Status | Implemented Screen / Route |
| :---: | :--- | :--- | :--- |
| **S1** | **Public Landing Page / Product Overview** (Value proposition, how it works, FAQ, sign-in entry) | Implemented (UI) | `/` (`HomePage.jsx`) |
| **S2** | **Forgot Password & Reset Password Flow** (Real expiring Gmail SMTP reset links + refresh-token revocation) | Implemented (UI + Backend) | `/forgot-password` (`ForgotPasswordPage.jsx`), `/reset-password` (`ResetPasswordPage.jsx`) |
| **S3** | **Email-Verified Profile & Security Settings** (Email-confirmed display name & notification updates, change password + security alert email) | Implemented (UI + Backend) | `/settings` (`ProfileSettingsPage.jsx`) |
| **S4** | **Room Roster / Test Takers List & Room Settings** (Proctor views enrolled test takers, shares join code, edits room settings) | Implemented (UI + Backend) | `/rooms/:roomId` → Proctor **Test Takers** & **Room Settings** tabs |
| **S5** | **Test Taker Native Material Access** (Read uploaded PDFs, images, and text files natively inside the room) | Implemented (UI + Backend) | `/rooms/:roomId` → **Materials** (`MaterialReaderPanel.jsx`, `GET /api/materials/{id}/file`) |
| **S6** | **Proctor Unified Exam Editor, Deadlines & Timer Configuration** (Edit MCQ/Identification/Essay items, answer keys, deadlines, retake rules, and `timeLimitMinutes` before publishing) | Implemented (UI + Backend) | `/rooms/:roomId` → Proctor **Exam Studio** (`ManualQuizBuilder.jsx`, `ReviewPublishEditor.jsx`) |
| **S7** | **Test Taker Results & Completed History View** (View completed exam scores, accuracy trend, and retake eligibility; **integrity flags & `VERIFIED` / `NEEDS_WATCHING` remain strictly silent and Proctor-only**) | Implemented (UI + Backend) | `/rooms/:roomId` → Test Taker **Room overview** & **Completed** exams (`TestTakerRoomOverview.jsx`, `TestTakerMaterialsAndExams.jsx`) |

---

## 3. Nice-to-Have Requirements (Enhancements / Future Scope)

*Non-critical additions that improve analytics, convenience, and scalability.*

| # | Requirement | Status | Notes |
| :---: | :--- | :--- | :--- |
| **N1** | **Analytics & Performance Charts** (Visual performance trends, class score distributions, anomaly charts using `Recharts`) | Partially Implemented | Live Test Taker **Accuracy over time** chart is implemented; remaining Proctor analytics (`M3`) in To Do. |
| **N2** | **Practice Studio — Persistent, AI-Editable Study Guides** (Saved per-user room study guides, interactive checklists, self-check prompts, inline AI editing & 2-step delete) | Implemented (UI + Backend) | `TestTakerOptionalPracticeTab.jsx`, `StudyGuideAiGenerator.java`, `/api/rooms/{roomId}/study-guides` |
| **N3** | **Notifications & Email Alerts** (Transactional HTML emails via Gmail SMTP) | Partially Implemented | Implemented for registration verification, password reset, profile change confirmation & password alerts; room-event alerts optional. |
| **N4** | **Exportable Reports** (Exporting grades, attempt telemetry, and triage logs to CSV/PDF) | Backlog | Future enhancement. |
| **N5** | **Cloud Object Storage Migration** (Swapping local file storage for Supabase Storage / S3 via `MaterialStorageService`) | Backlog (`M5`) | Future enhancement for multi-instance hosting. |
| **N6** | **Native PPTX Viewer, AI-Assisted Essay Grading & Reusable Templates** | Backlog (`M4`, `M5`) | Native PDF/Image/Text viewing is implemented; PPTX preview, AI essay rubric suggestions (`M4`), and quiz templates remain in Backlog. |
