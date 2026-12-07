# API reference (Phase 2)

Base path `/api`. JSON in, JSON out. Errors always look like:
```json
{ "error": { "message": "Please check the highlighted fields.", "details": [{ "field": "email", "message": "Invalid email" }] } }
```
Global limit: 600 requests per 15 minutes per IP. Form endpoints: 10 per hour per IP.

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Service status and database connection state |
| GET | `/products` | Active products. Query: `q` (text), `os` (`windows\|macos\|linux\|android\|ios\|web`), `delivery` (`saas\|download`) |
| GET | `/products/:slug` | One active product, or 404 |
| POST | `/contact` | Creates a support ticket. Body: `name, email, subject, message`, optional `company`, `category` (`general\|sales\|demo\|technical\|billing\|license`). Returns `{ ok, ticketNumber }` |
| POST | `/newsletter` | Body: `{ email }`. Idempotent; returns 201 whether or not the address already existed |

Public product responses never include download paths or access URLs; those are revealed only after activation (Phase 7).

Honeypot field `website` must be empty on `/contact` and `/newsletter`; non-empty submissions get a normal-looking success and are discarded.

Planned: `/auth/*` (Phase 3), `/checkout` and `/webhooks/stripe` (Phase 4–5), `/licenses`, `/activate` (Phase 6–7), `/admin/*` (Phase 8).
