# Authentication API

Base path: `/api/auth`

Authentication uses a short-lived JWT access token in the JSON response and a rotating refresh token in an `HttpOnly` cookie. Every account registers as a general `USER` (no global teacher/student role is chosen at registration — users become a **Proctor** when they create a room or a **Test Taker** when they join a room via code).

## Endpoints

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/register` | Public | Register a pending general user account and send a verification email |
| `POST` | `/verify-email` | Public | Verify an email using the token from the email link |
| `POST` | `/resend-verification` | Public | Resend a verification email when the account is still pending |
| `POST` | `/login` | Public | Verify credentials and issue access token + refresh cookie |
| `POST` | `/refresh` | Refresh cookie | Rotate the refresh token and issue a new access token |
| `POST` | `/logout` | Refresh cookie | Revoke the current refresh token and clear the cookie |
| `GET` | `/me` | Access JWT | Return the authenticated user's profile |

## Register Request

```json
{
  "firstName": "Briar",
  "lastName": "Elemino",
  "email": "briar@example.com",
  "password": "a-long-password"
}
```

## Login Request

```json
{
  "email": "briar@example.com",
  "password": "a-long-password"
}
```

Registration returns `201 Created` with no authentication tokens. The user must verify their email before signing in. Verification and resend requests use:

```json
{
  "token": "<verification-token>"
}
```

```json
{
  "email": "briar@example.com"
}
```

Verification links expire after 24 hours and can be used once. Resend is limited to once per minute and always returns `204 No Content`, whether or not an unverified account exists for the email.

## Login Authentication Response

```json
{
  "accessToken": "<signed-jwt>",
  "tokenType": "Bearer",
  "expiresIn": 900,
  "id": 1,
  "firstName": "Briar",
  "lastName": "Elemino",
  "email": "briar@example.com",
  "role": "USER"
}
```

The raw refresh token is delivered only through the `refreshToken` cookie (`HttpOnly`, `SameSite=Strict`, scoped to `/api/auth`).

## Notes

- Email addresses are trimmed and normalized to lowercase before lookup/storage.
- Passwords are BCrypt-hashed (strength 12) and must be between 8 and 72 UTF-8 characters.
- Room roles (`PROCTOR` vs. `TEST_TAKER`) are determined per room (`Room.proctor` vs. `RoomMember`), not during account registration.
- Set `FRONTEND_BASE_URL` to the deployed frontend origin so verification emails point to the right application.
