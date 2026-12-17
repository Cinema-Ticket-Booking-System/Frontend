# CineLux REST API Contract

> **Backend alignment status (2026-12-17, staging runtime verified):** the staging runtime `GET /v3/api-docs` exposes **58 paths / 66 schemas**; the 79-endpoint backend documentation includes routes that are **not** in the runtime (notably `/admin/showtimes*`, `/showtimes/{id}/seats`, `/showtimes/{id}/hold`, `/release`, and admin movie/catalog write routes). The frontend REST layer (`src/services/api/*` + `src/services/cinemaService.js`) was aligned 2026-12-17 for the runtime-confirmed showtime/schedule/seat-hold/booking/payment scope (all in REVIEW/IN PROGRESS; staging currently has 0 showtimes and 0 auditoriums so live data flows await fixtures): auth transport is memory-token + HttpOnly cookie/CSRF (API-008); auth/profile, public showtimes/schedule, auditoriums reads (`GET /auditoriums`, `/auditoriums/{id}`, `/auditoriums/{id}/seat-layout`), seat-holds, bookings, payments and tickets calls exist. **Runtime-derived adapters:** admin planner day/week comes from public `GET /showtimes` + `GET /auditoriums` + `GET /schedule` (metrics unknown/null, no fake zeros); live seat map comes from `GET /showtimes/{id}` + `GET /auditoriums/{id}` + `GET /auditoriums/{id}/seat-layout` + `GET /seat-holds/showtimes/{id}/unavailable-seats` (all seats priced at showtime `basePrice`, unavailable → `SOLD`); legacy `/showtimes/{id}/hold|release` service methods throw `501 UNSUPPORTED_LIVE_ENDPOINT` because the runtime lacks them. Payments use runtime method `KHQR` (documented `BAKONG_KHQR` is translated) and payment list path `/payments/me/booking/{bookingId}`. **The legacy sections below still describe frontend-only/mock shapes for the remaining undocumented or runtime-absent modules (admin bookings ledger, POS/manual booking, refunds, booking-level gate check-in, user directory, and the documented-only seat map/hold/admin planner shapes) which are mock-only or rejected with `501 UNSUPPORTED_LIVE_ENDPOINT` in live mode.** The canonical backend route reference is [docs/api/README.md](./api/README.md); see [API_SPEC_COMPARISON.md](./api/API_SPEC_COMPARISON.md) for the gap analysis. Registered in `docs/ai/repo-map.md` / `docs/ai/contracts.md`.

### 0. Documented backend flows (implemented)

This is the authoritative quick map for the aligned flows. DTOs use numeric `Long` IDs; `holdGroupId` is a UUID string.

| Flow | Frontend call(s) | Backend contract / behavior |
| --- | --- | --- |
| Login | `POST /auth/login` then `GET /users/me` with the new Bearer token | Login response is only `{ accessToken }` + HttpOnly refresh cookie; user profile is hydrated from `/users/me` |
| Register | `POST /auth/register { name, email, password }` → auto `POST /auth/login` → `GET /users/me` | Public registration cannot self-assign elevated roles |
| Session restore | `GET /users/me`, `POST /auth/refresh`, `POST /auth/logout` | `ADMIN | STAFF | CUSTOMER` mapped to `admin | scanner | customer` in the UI |
| Password recovery | `GET /auth/csrf` → `POST /auth/forgot-password { email }`; `GET /auth/csrf` → `POST /auth/reset-password { token, newPassword }` (no `confirmPassword` on the wire) | `200` on forgot-password to prevent enumeration; confirm-password is local validation only |
| Profile extras | `POST /auth/logout-all`, `POST /auth/verify-email { token }`, `POST /auth/resend-verification { email }`, `PATCH /users/me { name? }`, `PATCH /users/me/password { currentPassword, newPassword }` | Service methods exist; no dedicated UI screens yet |
| Seat map | **Runtime-derived (REVIEW):** `GET /showtimes/{id}` + `GET /auditoriums/{id}` + `GET /auditoriums/{id}/seat-layout` + `GET /seat-holds/showtimes/{id}/unavailable-seats` → `SeatMapView` | Runtime has no `GET /showtimes/{id}/seats`. Layout rows/seats provide label/row/col/tier/accessibility; unavailable numeric IDs → `SOLD`, others `AVAILABLE`. Every seat uses showtime `basePrice` (runtime has no per-seat showtime price). Unavailable endpoint requires Bearer; 401/403 shows a sign-in message instead of fake availability. Mock harness 25/25 pass; staging fixture verification pending. |
| Showtime holds (legacy) | `POST /showtimes/{showtimeId}/hold`, `POST /showtimes/{showtimeId}/release` | **Not in runtime OpenAPI.** `holdShowtimeSeats`/`releaseShowtimeSeats` throw `501 UNSUPPORTED_LIVE_ENDPOINT`; live flow uses the numeric seat-holds API below and `SeatSelectionPage` calls `holdSeats`. |
| Hold seats | `POST /seat-holds { showtimeId:Long, seatIds:Long[] }` → `201 SeatHoldResponse[]`; UI stores `holdGroupId` from the first row | Numeric showtime/seat IDs; live mode resolves seat labels via `GET /auditoriums/{auditoriumId}/seat-layout` so checkout keeps the UUID `holdGroupId` required by `POST /bookings` (REVIEW; staging fixture pending) |
| Release hold | `DELETE /seat-holds/group/{holdGroupId}` → `204` | Releasing is by `holdGroupId`, not by showtime/seat list |
| Seat availability | `GET /seat-holds/showtimes/{showtimeId}/unavailable-seats` → `Long[]` | Numeric unavailable seat IDs (held/booked); **requires Bearer** in staging runtime. Applied as overlay in `getSeatMap`; response does not distinguish held vs booked. |
| Create booking | `POST /bookings { holdGroupId }` → `201 BookingResponse` | Returns `bookingCode`, `totalAmount`, `currency`, `status: PENDING_PAYMENT`, `paymentDeadline` (REVIEW; upstream adapters ready, staging fixture pending) |
| Ownership/list | `GET /bookings/me`, `GET /bookings/me/{bookingId}`, `GET /booking-items/booking/{bookingId}` | Runtime paths confirmed; local runtime `GET /bookings/me` returned 500 while detail worked, so list response verification pending. My Tickets hydrates bookings from items + tickets; the admin ledger (`GET /bookings`) is undocumented and mock-only |
| KHQR payment | `POST /payments { bookingId:Long, paymentMethod: "KHQR", idempotencyKey }` → `201 PaymentQrResponse`; `GET /payments/me/{id}`; `GET /payments/me/booking/{bookingId}` | Runtime accepts method key `KHQR`; `paymentsApi.createPayment` defaults to it and translates documented `BAKONG_KHQR` → `KHQR`. List path is `/payments/me/booking/{bookingId}` (runtime OpenAPI; documented `-seats` was a typo). Checkout renders `qrImageBase64`, `qrString`, `md5`, `expiresAt`; same idempotency key returns the same payment. Idempotency persistence/retry lifecycle remains API-026 IN PROGRESS. |
| Verify payment | `POST /payments/me/{id}/verify` → `PaymentStatusResponse` | Live checkout polls every 5s; mock settles only when the user clicks Verify. `SUCCESS`/`SUCCESS_LATE` confirms booking and enables ticket issuance |
| Tickets | `GET /tickets/me`, `GET /tickets/{id}`, `GET /bookings/{id}/tickets`, `GET /tickets/{id}/qr` | Ticket list is `{ id, bookingItemId, checkedIn, checkedInAt }`; QR is a protected binary PNG with `Cache-Control: no-store` |
| Gate check-in | `POST /tickets/check-in { ticketCode }` (`STAFF`/`ADMIN`) | Ticket code is `TKT-` + 43 URL-safe Base64 chars; valid inside the documented check-in window (30 min before to 15 min after start). One ticket per seat, single use |

Booking statuses: `PENDING_PAYMENT | CONFIRMED | CANCELLED | EXPIRED`. Seat-hold statuses: `ACTIVE | RELEASED | EXPIRED | BOOKED`. Payment statuses: `PENDING | SUCCESS | SUCCESS_LATE | FAILED | EXPIRED | REFUNDED`.

Admin bookings ledger, refunds/cancellations, booking-level gate check-in, admin hold release, POS/manual-sale, and the user directory remain mock/placeholder behavior because no such routes are in the runtime API; live mode rejects them with `501 UNSUPPORTED_LIVE_ENDPOINT`. Documented bookings hide refund actions (`canRefund: false`). Admin planner day/week views are derived from public `GET /showtimes` + `GET /auditoriums` + `GET /schedule` because `/admin/showtimes*` is not in the staging runtime OpenAPI; live occupancy/revenue metrics are `null`/unknown. Genres/classifications CRUD exists at the API/service layer (no dedicated genre/classification admin screen yet).

Every endpoint below is **actually called by the frontend** through
[`src/services/apiClient.js`](../src/services/apiClient.js) and
[`src/services/cinemaService.js`](../src/services/cinemaService.js).
Mock mode is the default; REST is used only when `VITE_USE_MOCK_API=false`.

- Mock data shapes / derivation rules: [docs/DATA_MODEL.md](./DATA_MODEL.md), [docs/ai/contracts.md](./ai/contracts.md)
- ERD: [docs/schema/cinelux.dbml](./schema/cinelux.dbml)

---

## 1. Conventions

### Base URL

| Environment | Value |
| --- | --- |
| Dev (default) | `/api/v1` → Vite proxy → `VITE_API_PROXY_TARGET` (default `http://localhost:8080`) |
| Dev with remote `VITE_API_BASE_URL` | used verbatim |
| Build/preview | `VITE_API_BASE_URL` (default `http://localhost:8080/api/v1`) |

All paths in this document are relative to the base URL.

### Headers

```http
Authorization: Bearer <accessToken>
Content-Type: application/json
X-XSRF-TOKEN: <csrf token>        # only /auth/logout and /auth/refresh
```

- Axios runs with `withCredentials: true`; the refresh token and `XSRF-TOKEN` live in
  HttpOnly/cookie storage (never in the JS body). Live access JWTs are held only in
  module memory (`authStorage.js`) and are never written to localStorage/sessionStorage.
- `Authorization` is attached from memory to every request **except** the auth calls that
  do not need it: `/auth/login`, `/auth/register`, `/auth/refresh`, `/auth/csrf`,
  `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/verify-email`,
  `/auth/resend-verification`. `/auth/logout-all` still receives the Bearer token.

### Error envelope

Backend errors are surfaced as:

```json
{
  "timestamp": "2026-12-13T20:31:59.637Z",
  "status": 409,
  "error": "Conflict",
  "message": "Seats no longer available: B9"
}
```

`normalizeApiError()` maps this to an `Error` with `status`, `data`, `retryAfter`
(`Retry-After` header) and `isApiError: true`. `message` → `error` → network fallback
("Cannot reach the CineLux API. Is the backend running?") is the display text.

| Status | Meaning in this app |
| --- | --- |
| 400 | Invalid payload / bad query param |
| 401 | Access token missing/expired → one `POST /auth/refresh` retry |
| 403 | CSRF failure, or role not allowed (admin-only routes) |
| 404 | Unknown movie / showtime / booking / hall |
| 409 | Seat already sold/held/blocked, duplicate email, already checked in |
| 422 | Business rule rejected (refund after admission, held order not payable) |

### Roles

Backend `ADMIN | STAFF | CUSTOMER` → UI `admin | scanner | customer`
(`ROLE_MAP` in `cinemaService.js`).

- `CUSTOMER` — catalog, seats, hold, checkout, own bookings.
- `STAFF` — gate scan (`/admin/bookings/:id/verify-qr`).
- `ADMIN` — dashboard, movies CRUD, auditoriums, showtimes, ledger, refunds.

### Shared enums

```ts
type SeatStatus = "AVAILABLE" | "HELD" | "SOLD" | "BLOCKED";
type BookingStatus = "CONFIRMED" | "HELD" | "CHECKED_IN" | "REFUNDED";
type MovieStatus = "NOW_SHOWING" | "COMING_SOON" | "ARCHIVED";
type SessionStatus = "Available" | "Filling" | "Sold Out" | "Scheduled" | "Cancelled";
type Tier = "STANDARD" | "SWEET_SPOT" | "VIP_RECLINER" | "ADA_ACCESSIBLE";
type DcpStatus = "Ingested" | "Media Loaded" | "KDM Pending" | "Awaiting DCP";
```

### Endpoint index (legacy/mock reference)

> The index, booking-flow diagram and sections 2–11 below preserve the original frontend/mock contract shapes. For runtime-verified live routes and DTOs use section 0 and [docs/api/README.md](./api/README.md). In particular, live mode does not call `/showtimes/:id/seats`, `/showtimes/:id/hold`, `/showtimes/:id/release` or `/admin/showtimes*` (absent from staging runtime OpenAPI).

| # | Method | Path | Auth | Screen |
| --- | --- | --- | --- | --- |
| 1 | POST | `/auth/login` | — | Login |
| 2 | POST | `/auth/register` | — | Login (register tab) |
| 3 | GET | `/auth/csrf` | — | CSRF bootstrap |
| 4 | POST | `/auth/refresh` | cookie + CSRF | 401 recovery |
| 5 | POST | `/auth/logout` | Bearer + CSRF | Topbar sign-out |
| 6 | GET | `/users/me` | Bearer | Session restore |
| 7 | GET | `/users` | Bearer | Admin user directory |
| 8 | GET | `/movies` | — | Catalog, admin movies |
| 9 | GET | `/movies/:id` | — | Movie details |
| 10 | GET | `/movies/:id/showtimes` | — | Movie details date strip |
| 11 | GET | `/showtimes/:id/seats` | — | Seat map |
| 12 | POST | `/showtimes/:id/hold` | Bearer | Seat selection |
| 13 | POST | `/showtimes/:id/release` | Bearer | Seat selection back-out |
| 14 | GET | `/bookings` | Bearer | My Tickets, admin ledger |
| 15 | POST | `/bookings` | Bearer | Checkout, POS manual order |
| 16 | POST | `/admin/bookings/:id/verify-qr` | STAFF/ADMIN | Gate scanner |
| 17 | POST | `/admin/bookings/:id/refund` | ADMIN | Refund modal |
| 18 | POST | `/admin/bookings/:id/release` | ADMIN | Release held order |
| 19 | GET | `/admin/dashboard/metrics` | ADMIN | Dashboard |
| 20 | POST | `/admin/movies` | ADMIN | Movie form (create) |
| 21 | PUT | `/admin/movies/:id` | ADMIN | Movie form (edit) |
| 22 | DELETE | `/admin/movies/:id` | ADMIN | Movie row delete |
| 23 | POST | `/admin/movies/import` | ADMIN | Bulk import |
| 24 | GET | `/auditoriums` | ADMIN | Auditoriums page |
| 25 | PUT | `/admin/auditoriums/:id/layout` | ADMIN | Seat-layout editor |
| 26 | GET | `/admin/showtimes` | ADMIN | Showtimes day view |
| 27 | GET | `/admin/showtimes/week` | ADMIN | Weekly grid / Gantt |
| 28 | POST | `/admin/showtimes` | ADMIN | Schedule showtime |
| 29 | PUT | `/admin/showtimes/:id` | ADMIN | Reschedule / inspector |
| 30 | DELETE | `/admin/showtimes/:id` | ADMIN | Cancel session |

### Booking flow

```mermaid
sequenceDiagram
  participant UI
  participant API
  UI->>API: GET /showtimes/:id/seats
  API-->>UI: SeatMap (300 s hold window)
  UI->>API: POST /showtimes/:id/hold { seatIds }
  API-->>UI: { holdCode, expiresInSeconds: 300 }
  UI->>API: POST /bookings { holdCode, showtimeId, seats, customer, payment }
  API-->>UI: HydratedBooking (status CONFIRMED, ticketCode)
  UI->>API: GET /bookings?accountId=...
  API-->>UI: HydratedBooking[]
  Note over UI,API: Gate: POST /admin/bookings/:id/verify-qr { seatId }
```

---

## 2. Auth & Users

### 2.1 `POST /auth/login`

No auth header. Email is trimmed before sending.

**Request**

```json
{
  "email": "alex.rivera@cinelux.com",
  "password": "cine123"
}
```

**Response `200`**

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiJ9...",
  "tokenType": "Bearer",
  "expiresIn": 900,
  "user": {
    "id": "1",
    "name": "Alex Rivera",
    "email": "alex.rivera@cinelux.com",
    "role": "CUSTOMER",
    "phone": "+1 (555) 234-8901",
    "cinePassBalance": 25
  }
}
```

- Accepted variants: `accessToken` **or** `token`; payload at top level **or** under `data`.
- **`user`** is preferred in the login response; if absent, `loginWithBackend` hydrates it
  from `GET /users/me` using the new Bearer token. `AuthContext` treats a session as
  authenticated only when both `token` and `user` are present.
- `role` must be one of `ADMIN | STAFF | CUSTOMER` (or UI values `admin | scanner | customer`).
- Any `refreshToken` in the body is ignored; the durable refresh token is expected only as
  an HttpOnly cookie. Live client normalizes to `{ user, token }` (no refresh token in JS).
- `401` → `"Invalid email or password"`.
- Live `loginWithBackend` stores the returned access token in module memory only.

### 2.2 `POST /auth/register`

**Request** — only these three fields are sent (`phone` is collected in the UI but not transmitted today):

```json
{
  "name": "Ra Vattra",
  "email": "ra.vattra@example.com",
  "password": "cine123"
}
```

**Response `201`**

```json
{
  "id": "6",
  "name": "Ra Vattra",
  "email": "ra.vattra@example.com",
  "role": "CUSTOMER"
}
```

The UI immediately follows with `POST /auth/login` and returns that session, so the
register tab is one step. `409` on duplicate email.

### 2.3 `GET /auth/csrf`

Called before `POST /auth/refresh` and `POST /auth/logout`.

```json
{
  "headerName": "X-XSRF-TOKEN",
  "token": "3f9c1a7e-..."
}
```

The response also sets the `XSRF-TOKEN` cookie. `headerName` defaults to `X-XSRF-TOKEN`.

### 2.4 `POST /auth/refresh`

No body (`null`), `withCredentials: true`, CSRF header supplied by the interceptor.

**Response `200`**

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiJ9..."
}
```

- Single-flight: concurrent `401`s share one refresh POST.
- Only `accessToken` is read (top level or `data.accessToken`); it replaces the
  module-scoped memory token and emits `cinelux:auth-session` with
  `{ type: "refreshed", token }`; `AuthContext` updates its session token.
- Each original non-auth request replays at most once with the rotated Bearer token.
- Failure → memory token/user cleared and one `cinelux:auth-session` event with
  `{ type: "expired" }` emitted for all waiters; the original call rejects. Auth endpoints
  (`/auth/*`) never enter the refresh loop.

### 2.5 `POST /auth/logout`

No body. CSRF header (current-session logout does not require Bearer per the backend
reference). Expected `204` / `200`. Failures are swallowed — memory session and any
legacy/mock auth keys are always cleared.

### 2.6 `GET /users/me`

**Response `200`** — same `user` object as login (password/token never returned).

```json
{
  "id": "1",
  "name": "Alex Rivera",
  "email": "alex.rivera@cinelux.com",
  "role": "CUSTOMER",
  "phone": "+1 (555) 234-8901",
  "avatarUrl": null,
  "cinePassBalance": 25
}
```

`role` is mapped to the UI role. `401` → session is discarded.

### 2.7 `POST /auth/forgot-password`

No auth header. CSRF header `X-XSRF-TOKEN` (from `GET /auth/csrf`) is required.

**Request**

```json
{
  "email": "alex.rivera@cinelux.com"
}
```

**Response `200` / `202`**

```json
{
  "message": "If an account exists for that email, a password reset link has been sent."
}
```

- The backend emails a link to `http://localhost:5173/reset-password?token=<token>`;
  the token expires after `900` seconds and is single-use.
- The UI always renders the generic success state (mock and live) so unknown emails
  cannot be enumerated. `message` is displayed when the API supplies one.
- Mock mode returns `demoResetToken` plus `expiresInSeconds` so the recovery flow can be
  exercised without SMTP; the UI renders an "Open reset link" shortcut for it.

### 2.8 `POST /auth/reset-password`

No auth header. CSRF header required. The token comes from the emailed link
(`/reset-password?token=<token>`).

**Request**

```json
{
  "token": "qhBcQtnSsQA-KH0LuTNWhhn07IACvFoqf8bV50wFAnY",
  "newPassword": "Password123$",
  "confirmPassword": "Password123$"
}
```

**Response `200`**

```json
{
  "message": "Your password has been updated. Sign in with your new password."
}
```

- `400` / `422` → invalid, expired or already-used token, or password policy rejection;
  the normalized `message` is shown inline on the reset form.
- The UI enforces ≥ 8 characters and matching confirm fields before calling the API, then
  links back to `/login` with a success notice.

### 2.9 `GET /users`

**Response `200`** — `User[]` (credentials stripped).

```json
[
  {
    "id": "4",
    "name": "Alex Vance",
    "email": "admin@cinelux.com",
    "role": "ADMIN",
    "title": "Super Administrator",
    "badge": "SUPER ADMIN"
  },
  {
    "id": "3",
    "name": "Gate Check-In Lead",
    "email": "checker@cinelux.com",
    "role": "STAFF",
    "assignedGate": "Turnstile A/B"
  }
]
```

---

## 3. Catalog

### 3.1 `GET /movies`

| Query | Type | Notes |
| --- | --- | --- |
| `status` | `NOW_SHOWING \| COMING_SOON \| ARCHIVED` | `ALL`/empty = no filter |
| `search` | string | matches title or genre (case-insensitive) |

Params are forwarded as-is by Axios; pages currently call it with no params and filter client-side.

**Response `200`** — `Movie[]` with derived telemetry:

```json
[
  {
    "id": "mov_dune_p2",
    "title": "Dune: Part Two",
    "slug": "dune-part-two",
    "posterUrl": "/posters/dune-part-two.jpg",
    "durationMinutes": 166,
    "director": "Denis Villeneuve",
    "cast": ["Timothée Chalamet", "Zendaya", "Rebecca Ferguson", "Javier Bardem"],
    "rating": "PG-13",
    "rottenTomatoesScore": 93,
    "genres": ["Sci-Fi", "Adventure"],
    "formats": ["IMAX Dual Laser", "Dolby Atmos", "70mm"],
    "status": "NOW_SHOWING",
    "releaseDate": "2024-03-01",
    "synopsis": "Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family.",
    "trailerUrl": "https://www.youtube.com/watch?v=Way9Dexny3w",
    "distributor": "Warner Bros",
    "revenueSplitPercent": 58,
    "dcpStatus": "Ingested",
    "runWeeks": 4,

    "hallCount": 2,
    "hallNames": ["Hall 1", "Hall 2"],
    "screeningsPerWeek": 6,
    "avgOccupancyRate": 47.5,
    "grossVelocity": 12048,
    "nextScreening": {
      "id": "sess_101",
      "date": "2026-12-05",
      "startTime": "10:30",
      "endTime": "13:15",
      "hallId": "hall_01",
      "hallName": "Hall 1",
      "basePrice": 16,
      "capacity": 128,
      "bookedSeats": 68,
      "occupancyPercent": 53,
      "status": "Available"
    }
  }
]
```

Derived block is optional from the server's point of view — the UI reads it for the admin
telemetry widgets (`hallCount`, `hallNames`, `screeningsPerWeek`, `avgOccupancyRate`,
`grossVelocity`, `nextScreening`). Nullable: `durationMinutes`, `rottenTomatoesScore`,
`trailerUrl`, `revenueSplitPercent`; `cast` may be omitted.

### 3.2 `GET /movies/:id`

**Response `200`** — single `Movie` (same shape, telemetry included).
**`404`** when unknown; the details page shows its not-found state.

### 3.3 `GET /movies/:id/showtimes`

| Query | Type | Notes |
| --- | --- | --- |
| `date` | `YYYY-MM-DD` | optional; ignored when outside the published window |

**Response `200`**

```json
{
  "movieId": "mov_dune_p2",
  "date": "2026-12-05",
  "dates": [
    { "date": "2026-12-05", "showCount": 2 },
    { "date": "2026-12-06", "showCount": 1 }
  ],
  "halls": [
    {
      "hallId": "hall_01",
      "hallName": "Hall 1",
      "tag": "IMAX Laser",
      "name": "IMAX Grand Theater",
      "code": "HALL 01",
      "features": ["Dolby Atmos 12.1", "4K Laser IMAX", "Standard + VIP D"],
      "specs": { "spacing": "1150 mm", "aisle": "1400 mm", "incline": "18.5° Rake" },
      "curvedScreenLabel": "CURVED IMAX DUAL LASER SCREEN",
      "capacity": 128,
      "sessions": [
        {
          "id": "sess_101",
          "startTime": "10:30",
          "endTime": "13:15",
          "price": 16,
          "occupancyPercent": 53,
          "capacity": 128,
          "availableSeats": 60,
          "status": "Available"
        }
      ]
    }
  ]
}
```

`dates[]` always covers the published window (so the date strip never shifts);
`halls[]` only contains halls that actually screen the movie on `date`.

---

## 4. Seats & Holds

### 4.1 `GET /showtimes/:id/seats`

**Response `200`** — `SeatMap`

```json
{
  "showtimeId": "sess_101",
  "movieId": "mov_dune_p2",
  "movieTitle": "Dune: Part Two",
  "hallId": "hall_01",
  "hallName": "Hall 1 — IMAX Grand Theater",
  "showtimeLabel": "Dune: Part Two (IMAX Laser) • Today, Dec 5 • 10:30 • 68/128 seats (53% Booked)",
  "curvedScreenLabel": "CURVED IMAX DUAL LASER SCREEN",
  "holdDurationSeconds": 300,
  "matrix": { "rows": ["A", "B", "C", "D", "E", "F", "G", "H"], "columns": 16, "aisleAfterColumn": 8 },
  "pricingTiers": {
    "STANDARD": { "label": "Standard", "price": 14.5 },
    "SWEET_SPOT": { "label": "Sweet Spot", "price": 16 },
    "VIP_RECLINER": { "label": "VIP Recliner", "price": 18 },
    "ADA_ACCESSIBLE": { "label": "ADA Accessible", "price": 14.5 }
  },
  "seats": [
    { "id": "A1", "row": "A", "col": 1, "tier": "ADA_ACCESSIBLE", "price": 14.5, "status": "AVAILABLE", "accessible": true },
    { "id": "A2", "row": "A", "col": 2, "tier": "STANDARD", "price": 14.5, "status": "SOLD", "accessible": false },
    { "id": "H16", "row": "H", "col": 16, "tier": "VIP_RECLINER", "price": 18, "status": "HELD", "accessible": false }
  ]
}
```

- Tier prices are derived from the session `basePrice` + hall tier config, not stored per seat.
- `status` is `AVAILABLE | HELD | SOLD | BLOCKED`; `BLOCKED` seats are never bookable.
- `404` → page renders "Showtime not found".

### 4.2 `POST /showtimes/:id/hold`

**Request**

```json
{ "seatIds": ["B9", "B10"] }
```

**Response `200`**

```json
{
  "holdCode": "#HLD-84920",
  "showtimeId": "sess_101",
  "seatIds": ["B9", "B10"],
  "expiresInSeconds": 300
}
```

- `409` when any seat is `SOLD` or `BLOCKED` →
  `"Seats no longer available: B9, B10"`.
- The client stores `holdCode`/`seatIds` in `sessionStorage` and auto-releases on back-out via 4.3.

### 4.3 `POST /showtimes/:id/release`

**Request**

```json
{ "seatIds": ["B9", "B10"] }
```

**Response `200`**

```json
{ "showtimeId": "sess_101", "seatIds": ["B9", "B10"], "released": true }
```

Releasing an already-expired hold should still return `200` for idempotency.

---

## 5. Bookings & Checkout

### 5.1 `GET /bookings`

| Query | Type | Notes |
| --- | --- | --- |
| `accountId` | string | ownership filter (My Tickets, navbar badge) |
| `accountEmail` | string | fallback ownership filter |
| `status` | `CONFIRMED \| HELD \| CHECKED_IN \| REFUNDED` | `ALL` = no filter |
| `date` | `YYYY-MM-DD` | show date |
| `search` | string | orderId, ticketCode, customer name/email, movie title, seat id |

Ownership rule: `accountId` match **or** `accountEmail` match on
`accountEmail || customer.email` (case-insensitive). `accountId`/`accountEmail` are never
sent to the admin ledger.

**Response `200`** — `HydratedBooking[]`

```json
[
  {
    "orderId": "BK-88520",
    "holdCode": "#HLD-88520",
    "ticketCode": "TCK-88520-IMX",
    "showtimeId": "sess_101",
    "seats": ["B9", "B10"],
    "status": "CONFIRMED",
    "source": "POS-WEB-01",
    "accountId": "usr_customer_01",
    "accountEmail": "alex.rivera@cinelux.com",
    "customer": {
      "name": "Alex Rivera",
      "email": "alex.rivera@cinelux.com",
      "phone": "+1 (555) 234-8901",
      "smsOptIn": true
    },
    "payment": {
      "method": "Simulated Visa (4242)",
      "transactionId": "TXN-445566",
      "gateway": "Mock SSL Gate v4.2"
    },
    "gateValidation": {
      "validated": false,
      "timestamp": "",
      "turnstile": "Pending",
      "checkedInSeats": [],
      "seatValidations": {}
    },
    "refundedSeats": [],
    "seatRefunds": {},
    "holdExpiresInSeconds": null,

    "movieId": "mov_dune_p2",
    "movieTitle": "Dune: Part Two",
    "posterUrl": "/posters/dune-part-two.jpg",
    "rating": "PG-13",
    "durationMinutes": 166,
    "format": "IMAX Laser",
    "audioFormat": "Dolby Atmos 12.1",
    "hallId": "hall_01",
    "hall": "Hall 1",
    "hallName": "IMAX Grand Theater",
    "date": "2026-12-05",
    "showtime": "10:30",
    "endTime": "13:15",
    "seatDetails": [
      { "id": "B9", "row": "B", "col": 9, "tier": "STANDARD", "price": 14.5, "status": "AVAILABLE", "accessible": false },
      { "id": "B10", "row": "B", "col": 10, "tier": "STANDARD", "price": 14.5, "status": "AVAILABLE", "accessible": false }
    ],
    "pricingBreakdown": {
      "ticketCount": 2,
      "subtotal": 29,
      "imaxSurcharge": 2,
      "serviceFee": 0.4,
      "tax": 2.59,
      "total": 33.99
    }
  }
]
```

Per-seat gate/refund maps are keyed by seat id:

```json
{
  "seatValidations": { "B9": { "timestamp": "10:18:45", "turnstile": "Turnstile A" } },
  "seatRefunds": { "B10": { "timestamp": "14:02:11", "reason": "Customer request", "amount": 14.5 } }
}
```

`pricingBreakdown` rules (`calculateOrderTotals`): `subtotal = Σ seat.price`,
`imaxSurcharge = 1.00 × tickets`, `serviceFee = 0.20 × tickets`,
`tax = 8.25% of (subtotal + surcharges)`, all rounded to 2 dp.

### 5.2 `POST /bookings`

Used by **Checkout** (guest/customer) and by the **POS manual order** modal.

**Request — customer checkout**

```json
{
  "holdCode": "#HLD-84920",
  "showtimeId": "sess_101",
  "seats": ["B9", "B10"],
  "accountId": "usr_customer_01",
  "accountEmail": "alex.rivera@cinelux.com",
  "customer": {
    "name": "Alex Rivera",
    "email": "alex.rivera@cinelux.com",
    "phone": "+1 (555) 234-8901",
    "smsOptIn": true
  },
  "payment": {
    "method": "Simulated Visa (4242)",
    "transactionId": "TXN-445566",
    "gateway": "Mock SSL Gate v4.2"
  }
}
```

**Request — box-office (POS) manual order**

```json
{
  "showtimeId": "sess_101",
  "seats": ["E4", "E5"],
  "source": "POS-BOX-01",
  "rejectHeldSeats": true,
  "customer": {
    "name": "Walk-in Guest",
    "email": "guest@cinelux.com",
    "phone": "+1 (555) 019-2026"
  },
  "payment": {
    "method": "Cash",
    "transactionId": "TXN-POS-51234",
    "gateway": "Box Office"
  }
}
```

| Field | Required | Notes |
| --- | --- | --- |
| `showtimeId` | ✅ | must exist in the schedule |
| `seats` | ✅ | ≥ 1 seat id, uppercase (`B9`) |
| `holdCode` | — | when present, `HELD` seats are treated as owned by this hold |
| `rejectHeldSeats` | — | `true` (POS) rejects any `HELD` seat |
| `source` | — | defaults to `POS-WEB-01` |
| `accountId` / `accountEmail` | — | links the order to My Tickets |
| `customer` | — | defaults to `Guest Checkout / guest@cinelux.com` |
| `payment` | — | defaults to `Simulated Card / Stripe` |

**Response `201`** — `HydratedBooking` with `status: "CONFIRMED"`, generated
`orderId` (`BK-#####`), `ticketCode` (`TCK-#####-IMX|VIP|STD`) and empty
`gateValidation` / `refundedSeats` / `seatRefunds`.

**Errors**

| Status | Message pattern |
| --- | --- |
| 404 | `Showtime not found.` |
| 422 | `Select at least one seat.` |
| 409 | `Order unavailable — Sold: B9 • Held: B10 • Blocked: C3` |
| 402 | `Insufficient CinePass balance for this order.` (client-side guard today) |

### 5.3 `POST /admin/bookings/:id/verify-qr`

Gate scanner. Admits **one** seat when `seatId` is given, otherwise every pending seat.

**Request**

```json
{ "turnstile": "Turnstile A", "seatId": "B9" }
```

`seatId` is omitted (not `null`) when scanning a whole order.

**Response `200`** — updated `HydratedBooking`:

```json
{
  "orderId": "BK-88520",
  "status": "CHECKED_IN",
  "gateValidation": {
    "validated": true,
    "timestamp": "10:18:45",
    "turnstile": "Turnstile A",
    "checkedInSeats": ["B9", "B10"],
    "seatValidations": {
      "B9": { "timestamp": "10:18:45", "turnstile": "Turnstile A" },
      "B10": { "timestamp": "10:18:45", "turnstile": "Turnstile A" }
    }
  }
}
```

`status` stays `CONFIRMED` until **all** non-refunded seats are admitted, then flips to
`CHECKED_IN` and `validated: true`.

**Errors**

| Status | Message pattern |
| --- | --- |
| 404 | `Booking BK-88520 not found.` |
| 409 | `Seat B9 already checked in at 10:18:45 • Turnstile A.` |
| 409 | `Booking BK-88520 is already fully checked in.` |
| 409 | `Seat B9 is not part of booking BK-88520.` |
| 422 | `Booking BK-88520 is revoked and cannot be admitted.` (`REFUNDED`/`CANCELLED`) |
| 422 | `Booking BK-88520 is still on hold — payment not captured.` (`HELD`) |
| 422 | `Seat B9 was refunded — pass revoked.` |

### 5.4 `POST /admin/bookings/:id/refund`

**Request** — omit `seatIds` to refund every remaining seat:

```json
{ "reason": "Customer request", "seatIds": ["B10"] }
```

**Response `200`** — updated `HydratedBooking`:

```json
{
  "orderId": "BK-88520",
  "status": "CONFIRMED",
  "refundReason": "Customer request",
  "refundedSeats": ["B10"],
  "seatRefunds": {
    "B10": { "timestamp": "14:02:11", "reason": "Customer request", "amount": 14.5 }
  }
}
```

Full refund → `status: "REFUNDED"`, `gateValidation` reset
(`validated: false`, `turnstile: "Revoked"`, empty seat maps). Refunded seats return to
`AVAILABLE` on the seat map immediately.

**Errors**

| Status | Message pattern |
| --- | --- |
| 409 | `Seat B10 is already refunded.` |
| 409 | `Seat B9 already entered the auditorium and cannot be refunded.` |
| 409 | `Seat C7 is not part of BK-88520.` |
| 422 | `Booking BK-88520 is already fully refunded.` |
| 422 | `Held seats can only be released as a whole order.` |

### 5.5 `POST /admin/bookings/:id/release`

No body. Releases a `HELD` order's seats.

**Response `200`** — updated `HydratedBooking`. Mock semantics:
`status: "REFUNDED"`, `source: "RELEASED"`,
`refundReason: "Held seats released manually"`,
`gateValidation.turnstile: "Released"`, `validated: false`.
The admin ledger filters `source === "RELEASED"` out of revenue totals — a dedicated
`RELEASED` status would be cleaner if the backend can add it.

---

## 6. Admin Dashboard

### 6.1 `GET /admin/dashboard/metrics`

| Query | Type | Notes |
| --- | --- | --- |
| `date` | `YYYY-MM-DD` | defaults to the published day |

**Response `200`**

```json
{
  "date": "2026-12-05",
  "availableDates": [
    { "date": "2026-12-05", "label": "Today, Dec 5" },
    { "date": "2026-12-06", "label": "Sat, Dec 6" }
  ],
  "hallFilters": [
    {
      "id": "hall_01",
      "hallKey": "Hall 1",
      "label": "Hall 1 — IMAX Grand Theater",
      "totalSeats": 128
    }
  ],
  "systemStatus": {
    "online": true,
    "node": "HALL-OPERATIONS-PRIME",
    "activeHalls": 3,
    "mode": "Live Operations Active",
    "date": "2026-12-05"
  },
  "kpis": {
    "totalBookings": { "value": 184, "deltaPercent": 6.4, "subtext": "184 tickets issued" },
    "confirmedSales": { "value": 2964.5, "currency": "USD", "deltaAmount": 212.25, "subtext": "$16.11 avg yield" },
    "occupancyRate": { "ratePercent": 48, "capacity": 384, "peakTime": "19:45" }
  },
  "turnoverAlert": {
    "movieId": "mov_dune_p2",
    "movieTitle": "Dune: Part Two",
    "hall": "Hall 1",
    "status": "Turnover clean completed",
    "subtext": "12 gate validations logged",
    "countdownText": "T-00:18:00 TO TURNOVER",
    "turnstileFlow": {
      "gateHealthPercent": 66.7,
      "totalEntries": 12,
      "flowDistribution": [3, 5, 4],
      "buckets": [
        { "label": "T-30 → T-20", "entries": 3 },
        { "label": "T-20 → T-10", "entries": 5 },
        { "label": "T-10 → T-0", "entries": 4 }
      ]
    }
  },
  "showtimesOccupancy": [
    {
      "id": "sess_101",
      "movieId": "mov_dune_p2",
      "movieTitle": "Dune: Part Two",
      "format": "IMAX Laser",
      "posterUrl": "/posters/dune-part-two.jpg",
      "hallId": "hall_01",
      "hall": "Hall 1",
      "hallName": "IMAX Grand Theater",
      "time": "10:30",
      "price": 16,
      "occupancy": { "booked": 68, "total": 128, "percentage": 53 },
      "status": "Available"
    }
  ]
}
```

`turnoverAlert` is `null` when the day has no sessions. `showtimesOccupancy` is the flat
per-session row list used by the dashboard table.

---

## 7. Admin Movies

### 7.1 `POST /admin/movies`

**Request** (`MovieFormModal` payload; `id`/`slug`/`posterUrl` may be generated server-side)

```json
{
  "id": "mov_quiet_place_2",
  "title": "A Quiet Place Part II",
  "slug": "a-quiet-place-part-ii",
  "posterUrl": "/posters/a-quiet-place-part-ii.jpg",
  "trailerUrl": "https://www.youtube.com/watch?v=XEMwSdne6UE",
  "durationMinutes": 97,
  "director": "John Krasinski",
  "rating": "PG-13",
  "rottenTomatoesScore": 91,
  "genres": ["Horror", "Thriller"],
  "formats": ["Dolby Atmos", "Digital 4K"],
  "status": "NOW_SHOWING",
  "releaseDate": "2026-12-19",
  "synopsis": "The Abbott family must now face the terrors of the outside world.",
  "distributor": "Paramount Pictures",
  "revenueSplitPercent": 52,
  "dcpStatus": "Awaiting DCP",
  "runWeeks": 3
}
```

**Response `201`** — created `Movie` with derived telemetry (`hallCount`, `hallNames`,
`screeningsPerWeek`, `avgOccupancyRate`, `grossVelocity`, `nextScreening`). `nextScreening`
is `null` until sessions are scheduled.

`409` on duplicate `slug`; `400` on missing title/director, `durationMinutes` outside
1–600, `rottenTomatoesScore` outside 0–100, `revenueSplitPercent` outside 0–100.

### 7.2 `PUT /admin/movies/:id`

The form sends the **same full payload** as create (with `id` present), so treat this as a
replace/merge of the editable fields:

```json
{
  "id": "mov_dune_p2",
  "title": "Dune: Part Two",
  "slug": "dune-part-two",
  "posterUrl": "/posters/dune-part-two.jpg",
  "trailerUrl": "https://www.youtube.com/watch?v=Way9Dexny3w",
  "durationMinutes": 166,
  "director": "Denis Villeneuve",
  "rating": "PG-13",
  "rottenTomatoesScore": 93,
  "genres": ["Sci-Fi", "Adventure"],
  "formats": ["IMAX Dual Laser", "Dolby Atmos", "70mm"],
  "status": "NOW_SHOWING",
  "releaseDate": "2024-03-01",
  "synopsis": "Paul Atreides unites with Chani and the Fremen...",
  "distributor": "Warner Bros",
  "revenueSplitPercent": 58,
  "dcpStatus": "Ingested",
  "runWeeks": 4
}
```

Other admin actions send **partial** patches:

| Action | Body |
| --- | --- |
| DCP status change | `{ "dcpStatus": "Media Loaded" }` |
| Archive / status change | `{ "status": "ARCHIVED" }` |

**Response `200`** — updated `Movie` (re-enriched). `404` when unknown.

### 7.3 `DELETE /admin/movies/:id`

No body. **Response `200`** with the deleted `Movie`.
`409` if the movie still has scheduled showtimes (recommended backend rule; the mock
deletes unconditionally).

### 7.4 `POST /admin/movies/import`

**Request**

```json
{
  "movies": [
    {
      "id": "mov_import_1",
      "title": "Imported Feature",
      "slug": "imported-feature",
      "durationMinutes": 108,
      "director": "Jane Doe",
      "rating": "PG",
      "genres": ["Drama"],
      "formats": ["Digital 4K"],
      "status": "COMING_SOON",
      "releaseDate": "2027-01-08",
      "distributor": "Indie Line"
    }
  ]
}
```

**Response `200`/`201`** — `Movie[]` of imported **and updated** rows. Upsert key: `id`,
falling back to `slug`.

---

## 8. Admin Auditoriums

### 8.1 `GET /auditoriums`

> Note: the client calls `/auditoriums` (not `/admin/auditoriums`). Either expose both, or
> align the frontend with the tracker's `/admin/auditoriums` route.

**Response `200`** — enriched `Hall[]`

```json
[
  {
    "id": "hall_01",
    "name": "IMAX Grand Theater",
    "code": "HALL 01",
    "tag": "IMAX Laser",
    "status": "Active",
    "features": ["Dolby Atmos 12.1", "4K Laser IMAX", "Standard + VIP D"],
    "curvedScreenLabel": "CURVED IMAX DUAL LASER SCREEN",
    "specs": { "spacing": "1150 mm", "aisle": "1400 mm", "incline": "18.5° Rake" },
    "pricingTiers": {
      "STANDARD": { "label": "Standard", "price": 12 },
      "SWEET_SPOT": { "label": "Sweet Spot", "price": 15 },
      "VIP_RECLINER": { "label": "VIP Recliner", "price": 18 },
      "ADA_ACCESSIBLE": { "label": "ADA Accessible", "price": 12 }
    },
    "matrix": { "rows": ["A", "B", "C", "D", "E", "F", "G", "H"], "columns": 16, "aisleAfterColumn": 8 },
    "seats": [
      { "id": "C5", "row": "C", "col": 5, "tier": "SWEET_SPOT", "price": 15, "status": "AVAILABLE", "accessible": false }
    ],

    "totalSeats": 128,
    "bookableSeats": 128,
    "calculatedMaxGross": 1968,
    "utilization": 41.2
  }
]
```

Stored fields: `matrix`, `pricingTiers`, optional per-seat `seats` overrides.
Derived: `totalSeats` (= `rows × columns`), `bookableSeats` (non-`BLOCKED`),
`calculatedMaxGross` (Σ non-blocked tier price), `utilization`
(booked/capacity across all sessions, 1 dp).

### 8.2 `PUT /admin/auditoriums/:id/layout`

**Request**

```json
{
  "matrix": { "rows": ["A", "B", "C", "D", "E", "F", "G", "H"], "columns": 16, "aisleAfterColumn": 8 },
  "pricingTiers": {
    "STANDARD": { "label": "Standard", "price": 12 },
    "SWEET_SPOT": { "label": "Sweet Spot", "price": 15 },
    "VIP_RECLINER": { "label": "VIP Recliner", "price": 18 },
    "ADA_ACCESSIBLE": { "label": "ADA Accessible", "price": 12 }
  },
  "seats": [
    { "id": "A1", "row": "A", "col": 1, "tier": "ADA_ACCESSIBLE", "price": 12, "status": "AVAILABLE", "accessible": true },
    { "id": "C5", "row": "C", "col": 5, "tier": "SWEET_SPOT", "price": 15, "status": "BLOCKED", "accessible": false }
  ],
  "totalSeats": 128,
  "bookableSeats": 127,
  "calculatedMaxGross": 1953
}
```

- The three totals are **derived** values sent for convenience; the backend should
  recompute and ignore them (`updateHallLayout` strips them in mock mode).
- Persist `matrix`, `pricingTiers` and the `seats` override list; `BLOCKED` overrides must
  survive a reload.

**Response `200`** — enriched `Hall` (same shape as 8.1). `404` for unknown hall id;
`400` when `matrix.rows` is empty or the per-seat ids don't fit the matrix.

---

## 9. Admin Showtimes

### 9.1 `GET /admin/showtimes`

| Query | Type | Notes |
| --- | --- | --- |
| `date` | `YYYY-MM-DD` | defaults to the published day |

**Response `200`** — `ShowtimeDay`

```json
{
  "date": "2026-12-05",
  "timelineWindow": { "startHour": 10, "endHour": 24, "stepMinutes": 30 },
  "kpis": {
    "scheduledShows": 6,
    "collisionStatus": "No Collisions",
    "occupancyPercent": 41,
    "dayGross": 2450,
    "sanitizationPercent": 100
  },
  "halls": [
    {
      "hallId": "hall_01",
      "hallName": "Hall 1",
      "tag": "IMAX Laser",
      "capacity": 128,
      "sessions": [
        {
          "id": "sess_101",
          "date": "2026-12-05",
          "movieId": "mov_dune_p2",
          "movieTitle": "Dune: Part Two",
          "moviePosterUrl": "/posters/dune-part-two.jpg",
          "hallId": "hall_01",
          "hallName": "Hall 1",
          "tag": "IMAX Laser",
          "capacity": 128,
          "startTime": "10:30",
          "endTime": "13:15",
          "basePrice": 16,
          "occupancyPercent": 53,
          "bookedSeats": 68,
          "availableSeats": 60,
          "status": "Available",
          "grossRevenue": 1088,
          "cleaningBufferMinutes": 20,
          "vipPodReserve": 2
        }
      ]
    }
  ]
}
```

`halls[]` always lists every auditorium (empty `sessions` for unscheduled days) so the
Gantt rows never disappear.

### 9.2 `GET /admin/showtimes/week`

| Query | Type | Notes |
| --- | --- | --- |
| `date` | `YYYY-MM-DD` | week start; defaults to the published day |

**Response `200`**

```json
{
  "weekStart": "2026-12-05",
  "timelineWindow": { "startHour": 10, "endHour": 24, "stepMinutes": 30 },
  "days": [
    {
      "date": "2026-12-05",
      "timelineWindow": { "startHour": 10, "endHour": 24, "stepMinutes": 30 },
      "kpis": { "scheduledShows": 6, "occupancyPercent": 41, "dayGross": 2450 },
      "halls": []
    }
  ]
}
```

Exactly 7 entries, oldest first, each a full `ShowtimeDay`.

### 9.3 `POST /admin/showtimes`

**Request** (the modal also sends display-only fields; the backend may ignore them)

```json
{
  "date": "2026-12-09",
  "hallId": "hall_02",
  "movieId": "mov_dune_p2",
  "movieTitle": "Dune: Part Two",
  "startTime": "19:45",
  "endTime": "22:30",
  "basePrice": 14.5,
  "occupancyPercent": 0,
  "status": "Scheduled",
  "cleaningBufferMinutes": 20,
  "grossRevenue": 0
}
```

Server-side requirements: `date`, `hallId`, `movieId`, `startTime`, `endTime`,
`basePrice`; optional `cleaningBufferMinutes`, `vipPodReserve`.

**Response `201`** — decorated `Session` (shape in 9.1) with a generated `id`
(`sess_rt_<epoch>` in mock mode), empty seat inventory and `status: "Scheduled"`.

**Errors**

| Status | Message pattern |
| --- | --- |
| 404 | `Select a valid auditorium.` |
| 409 | `Collision: Hall 2 19:45–22:30 overlaps "Nosferatu" (20:00–22:10).` |
| 422 | `End time must be after start time.` |

### 9.4 `PUT /admin/showtimes/:id`

Partial patch — only send changed fields.

**Request — reschedule** (drag & drop / modal)

```json
{
  "hallId": "hall_02",
  "movieId": "mov_dune_p2",
  "date": "2026-12-10",
  "startTime": "20:15",
  "endTime": "23:00",
  "basePrice": 15,
  "cleaningBufferMinutes": 20
}
```

**Request — inspector toggles**

```json
{ "basePrice": 16.5 }
```

```json
{ "cleaningBufferMinutes": 0 }
```

```json
{ "vipPodReserve": 2 }
```

```json
{ "status": "Cancelled" }
```

Accepted keys: `movieId`, `date`, `hallId`, `startTime`, `endTime`, `basePrice`, `status`,
`statusOverride`, `cleaningBufferMinutes`, `vipPodReserve`. `status` is stored as the
displayed override; omit it to let occupancy derive
`Available | Filling | Sold Out | Scheduled | Cancelled`.

**Response `200`** — updated decorated `Session`. Changing `hallId` must re-seed seat
inventory for the new hall.

### 9.5 `DELETE /admin/showtimes/:id`

No body. Soft-cancels the session.

**Response `200`** — decorated `Session` with `status: "Cancelled"`.
`404` when unknown. Cancelled sessions stay visible in the schedule and are excluded from
day KPIs.

---

## 10. Backend implementation checklist

1. **Route prefixes** — the tracker names several routes that differ from the client:
   `/admin/auditoriums` (client: `GET /auditoriums`), `/checkout` (client:
   `POST /bookings`), `/my-tickets` (client: `GET /bookings?accountId=`). Add aliases or
   change the client, not both.
2. **Auth response shape** — return `{ accessToken, tokenType, expiresIn, refreshToken?, user }`.
   `refreshToken` must also be set as an HttpOnly cookie (the client posts `null` to
   `/auth/refresh`).
3. **CSRF** — `POST /auth/refresh` and `/auth/logout` require `X-XSRF-TOKEN` obtained from
   `GET /auth/csrf`.
4. **Roles** — `ADMIN`, `STAFF`, `CUSTOMER`. Gate scanning must accept `STAFF`.
5. **Derived fields** — the UI renders `occupancyPercent`, `status`, `grossRevenue`,
   `pricingBreakdown`, `totalSeats`/`bookableSeats`/`calculatedMaxGross`, and dashboard
   KPIs directly; the backend must return them ready-made or the screens show blanks.
6. **Per-seat gate/refund maps** — `seatValidations` and `seatRefunds` must be keyed by seat
   id; a booking-level boolean alone regresses the scanner and refund modals.
7. **Idempotency** — seat release, verify-qr and refund are retried by the UI; repeated
   calls should return the current state or a `409` with a clear message.
8. **Status codes** — `201` for created movie/showtime/booking; `204` for logout; `200`
   elsewhere.
