# Supabase PostgreSQL Integration

**tarsIQ** uses **Supabase** as its hosted **PostgreSQL** database, connected directly from Spring Boot over JDBC with SSL.

> **Architecture note:** Authentication stays handled by Spring Boot's existing JWT + `HttpOnly` refresh cookie system (`AuthController` / `SecurityConfig`). Supabase is used strictly as the hosted PostgreSQL database (no Supabase Auth SDK or `pgvector` extension required).

---

## 1. Create a Supabase Project

1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Save your **Database Password** securely.
3. Click **Connect** at the top of your Supabase dashboard → choose **Connection string** → select **Session pooler** (port `5432`, recommended for IPv4 networks and persistent Spring Boot / Hibernate apps).

You will get a URI similar to:
```text
postgresql://postgres.<project-ref>:[YOUR-DATABASE-PASSWORD]@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres
```

---

## 2. Configure `backend/.env`

Copy `backend/.env.example` to `backend/.env` (git-ignored) and split the Supabase URI into Spring Boot's JDBC variables:

```env
SPRING_PROFILES_ACTIVE=supabase

DB_URL=jdbc:postgresql://aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require
DB_USER=postgres.<project-ref>
DB_PASSWORD=<your-database-password>

JWT_SECRET=replace-with-at-least-32-random-characters
REFRESH_COOKIE_SECURE=false

OPENAI_API_KEY=<your-gemini-or-openai-api-key>
OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
OPENAI_MODEL=gemini-2.5-flash

CORS_ALLOWED_ORIGINS=http://localhost:5173
MAIL_CONSOLE_MODE=true
```

### Important JDBC & Security Notes
- Always prefix `DB_URL` with `jdbc:postgresql://` and append `?sslmode=require`.
- Do **not** embed the username or password inside `DB_URL` — keep them in `DB_USER` and `DB_PASSWORD`.
- Use the **Session pooler** (port `5432`), not the Transaction pooler (port `6543`), because Hibernate uses prepared statements.
- `JWT_SECRET` (at least 32 UTF-8 bytes) is **required** in the `supabase` profile (no local fallback secret is used outside `dev`/`test`), and `TestUserSeeder` does not run in `supabase`.

---

## 3. Start Spring Boot Against Supabase

Run the PowerShell launcher from the repo root:

```powershell
.\backend\run-supabase.ps1
```

On startup:
1. `application-supabase.yml` configures HikariCP for the Supabase pooler (`maximum-pool-size: 5`).
2. Hibernate (`spring.jpa.hibernate.ddl-auto: update`) automatically creates and updates all tables (`users`, `refresh_tokens`, `rooms`, `room_members`, `materials`, `study_guides`, `quizzes`, `questions`, `exam_progress`, `attempts`, `attempt_answers`, `micro_defenses`) in the `public` schema.
3. Open **Table Editor** in the Supabase dashboard to verify the tables were created.
