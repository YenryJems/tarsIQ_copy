# Contributing to tarsIQ

See [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md) for the complete system concept, room-based Proctor/Test Taker flow, AI Micro-Defense specification, and milestone checklist.

## Monorepo Layout

| Workspace | Path | Stack |
| --- | --- | --- |
| **Backend** | `backend/` | Java 25, Spring Boot 4.1, Spring Security (JWT + Refresh Cookie), Spring Data JPA (`ddl-auto: update`), Apache Tika |
| **Frontend** | `frontend/` | React 19, Vite 6, Tailwind CSS v4, `lucide-react`, TanStack Query v5, Recharts, Vitest |
| **Database** | `backend/.env` | Supabase PostgreSQL (Session Pooler JDBC + SSL) |
| **Docs** | `docs/` | Project plan, Supabase guide, API docs, and architecture diagrams |

## Coding Standards

### Backend (`backend/src/main/java/edu/citu/tarsiq/`)
- **`common/`**: Shared cross-module DTOs, enums (`DifficultyLevel`, `MaterialStatus`, `TriageStatus`), constants, and utilities.
- **`domain/` & `repository/`**: JPA `@Entity` classes (`User`, `Room`, `RoomMember`, `Material`, `Quiz`, `Question`, etc.) and enums (`Role`, `RoomRole`) in `domain/`, with one Spring Data JPA repository per entity in `repository/`.
- **`service/`, `controller/`, `dto/`**: Business logic in `service/`, REST endpoints in `controller/`, and request/response records in `dto/`. Never expose JPA entities directly from controllers.
- **Room-Scoped Authorization**: Accounts register as general `USER`s. Enforce `PROCTOR` (room creator) vs. `TEST_TAKER` (joined room member) permissions per room in the service layer.

### Frontend (`frontend/src/`)
- **Styling**: Pure **Tailwind CSS v4** (`@tailwindcss/vite`) with `lucide-react` icons.
- **API & Auth (`src/api/`, `src/auth/`, `src/context/`)**: Use the centralized Axios client (`httpClient.js`) with the access token stored in memory inside `AuthContext`.
- **Feature Modules (`src/features/`)**: Group pages and components by domain (`rooms`, `quizzes`, `settings`).

## Secrets & Environment Variables

Never commit `.env` files, database passwords, API keys, or uploaded materials. Use `.env.example`, `backend/.env.example`, and `frontend/.env.example` as templates.
