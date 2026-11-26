# PhishGuard — API Reference, Database Schema & Security Architecture

---

## 1. Security Controls Implemented

1. **Authentication & Cookie Security (`backend/app/api/routes/auth.py` & `backend/app/core/security.py`):**
   - Passwords are hashed using **Argon2id** via `argon2-cffi` (`PasswordHasher`).
   - Sessions issue short-lived JWT access tokens (`phishguard_access` HttpOnly cookie + in-memory authorization header) paired with rotating refresh tokens (`phishguard_refresh` HttpOnly cookie, SHA-256 digested inside SQLite `refresh_sessions` table).
   - State-mutating authenticated requests validate double-submit CSRF tokens (`phishguard_csrf` cookie matched against `X-CSRF-Token` request header).
   - No tokens, passwords, or private keys are persisted in browser `localStorage`.

2. **SSRF, URL Handling & XSS Protections (`backend/app/services/ml_service.py`):**
   - Submitted URLs are strictly validated as `http://` or `https://` syntax; PhishGuard **never opens network sockets or headless browsers** against user-submitted links.
   - Stored URLs are transformed into non-clickable redacted forms (`hxxp://` / `hxxps://`) alongside SHA-256 `url_hash` digests.

3. **HTTP Middleware (`backend/app/middleware/security.py`):**
   - Injects `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Permissions-Policy`.
   - Enforces sliding-window per-IP rate limiting across auth, scanning, and global API routes (with high threshold exemption or controlled configuration under `TESTING=1`).

---

## 2. Database Tables (`backend/app/models/tables.py`)

| Table | Purpose | Key Foreign Keys |
| :--- | :--- | :--- |
| `users` | Registered analysts and administrators (`role`: `user` / `admin`) | — |
| `user_preferences` | Saved theme mode, notification toggles, default blockchain auto-record | `user_id -> users.id` |
| `refresh_sessions` | Revocable SHA-256 hashed refresh session tokens | `user_id -> users.id` |
| `password_reset_tokens` | Short-lived SHA-256 password reset tokens with expiration | `user_id -> users.id` |
| `scans` | URL/bulk/email/QR scan predictions, probability, risk score, features JSON | `user_id -> users.id` |
| `blockchain_records` | Anchored `scan_id_hash`, `url_hash`, `record_hash`, tx hash, block, gas used | `scan_id -> scans.id` |
| `threat_reports` | User-submitted threat reports with moderation workflow | `user_id -> users.id`, `scan_id -> scans.id` |
| `notifications` | User alert queue (`is_read`, severity `type`) | `user_id -> users.id` |
| `quiz_results` | Persistent cybersecurity awareness quiz attempt scores | `user_id -> users.id` |
| `admin_audit_logs` | Role-gated log of user status changes & threat moderations | `admin_id -> users.id` |

---

## 3. FastAPI REST Endpoints

| Group | Prefix | Verified Endpoints |
| :--- | :--- | :--- |
| **Auth** | `/api/auth` | `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /me`, `POST /forgot-password`, `POST /reset-password` |
| **Scanning** | `/api/scans` | `POST /url`, `POST /bulk`, `POST /email`, `GET /export`, `GET ""` (paginated history), `GET /{scan_id}`, `DELETE /{scan_id}` |
| **Dashboard** | `/api/dashboard` | `GET /stats`, `GET /activity`, `GET /threat-distribution` |
| **Blockchain** | `/api/blockchain` | `GET /status`, `GET /stats`, `POST /record/{scan_id}`, `GET /records`, `GET /transaction/{tx_hash}`, `GET /verify/{scan_id}`, `POST /verify-demo` |
| **ML Analytics** | `/api/ml` | `GET /status`, `GET /metrics`, `GET /models`, `GET /features`, `GET /experiments` |
| **Threats** | `/api/threats` | `POST /report`, `GET /stats`, `GET ""`, `GET /{report_id}` |
| **Reports** | `/api/reports` | `GET ""`, `GET /{scan_id}`, `GET /{scan_id}/download` (`json` / `csv`) |
| **Notifications** | `/api/notifications` | `GET ""`, `PATCH /read-all`, `PATCH /{notification_id}/read`, `DELETE /{notification_id}` |
| **Profile** | `/api/profile` | `GET ""`, `PATCH ""`, `POST /change-password`, `GET /preferences`, `PATCH /preferences`, `GET /export-data`, `POST /delete-account`, `POST /quiz-results` |
| **Admin** | `/api/admin` | `GET /stats`, `GET /users`, `PATCH /users/{user_id}/status`, `GET /threats`, `PATCH /threats/{report_id}`, `GET /audit-logs` |
| **Health** | `/api/health` | `GET ""`, `GET /database`, `GET /model`, `GET /blockchain` |
