# Backend API Docs — Agent Entry Point

Base URL: `http://localhost:8080/api/v1`

**Implementation status (2026-12-17):** the frontend REST layer is aligned to the 79 endpoints in the updated backend documentation (`src/services/api/*`, `src/services/cinemaService.js`). Mock mode stays the default and keeps its legacy-shaped mocks.

- **Auth/profile (13):** `/auth/csrf`, register/login/refresh/logout/logout-all, verify-email, resend-verification, forgot/reset-password, `/users/me` GET/PATCH, `/users/me/password`. CSRF is attached to every documented CSRF-protected auth mutation (logout-all, verify-email, resend-verification included); login/register stay exempt.
- **Genres & classifications (10):** full CRUD on `/genres` and `/classifications` (`GET` list/by-id, `POST`, `PUT`, `DELETE`).
- **Auditoriums, catalog & seats (17):** `GET/POST/PUT/DELETE /auditoriums`, `/auditoriums/{id}/seat-layout`, `/catalog/auditoriums*`, `/seats*` (list by auditorium, single, create, bulk create, update, delete single/all), and `PUT /admin/auditoriums/{id}/layout` mapped to `LayoutRequest`.
- **Movies (6):** public catalog at `GET /catalog/movies` (`status` + `search`) and `GET /catalog/movies/{id}`; admin writes at `POST /admin/movies`, partial `PUT /admin/movies/{id}` (also used for status/archive), `DELETE /admin/movies/{id}` and bulk `POST /admin/movies/import { movies }`. `movieMappers.js` targets the documented `MovieRequest`/`MovieUpdateRequest`/`MovieCatalogResponse` shapes (`ARCHIVED` status enum, `movieScore` 0–10, `rottenTomatoesScore` 0–100, `dcpStatus`, `classificationId`, `genreIds[]`/`genres[]`, partial-safe omits).
- **Showtimes & schedule (11):** public `GET /showtimes`, `GET /showtimes/{id}`, `GET /schedule`; admin planner `GET /admin/showtimes?date=`, `GET /admin/showtimes/week?date=`, `POST /admin/showtimes`, partial `PUT /admin/showtimes/{id}`, `DELETE /admin/showtimes/{id}` (cancel). Customer movie showtimes are derived from public `GET /showtimes` (there is no `/movies/{id}/showtimes`).
- **Showtime seat map & holds (3):** `GET /showtimes/{id}/seats` drives the live seat map; `POST /showtimes/{id}/hold` and `POST /showtimes/{id}/release` are exposed via `holdShowtimeSeats`/`releaseShowtimeSeats`. The checkout path keeps `POST /seat-holds` + `DELETE /seat-holds/group/{holdGroupId}` because `POST /bookings` requires the UUID `holdGroupId`; label seats from the seat map are resolved to numeric seat IDs via `GET /auditoriums/{id}/seat-layout`.
- **Bookings, holds, payments, tickets (22):** unchanged documented purchase flow (`/seat-holds*`, `POST/GET /bookings`, `/bookings/me/{id}`, `/booking-items/booking/{id}`, `/payments*`, `/tickets*`). The documented `-seats` suffix on `GET /payments/me/booking/{bookingId}-seats` is kept verbatim pending OpenAPI confirmation.
- **Dashboard metrics:** derived client-side from documented `GET /admin/showtimes` + `/admin/showtimes/week` (the undocumented `/admin/dashboard/metrics` call is gone).

Remaining undocumented and therefore mock-only (live mode returns an explicit `501 UNSUPPORTED_LIVE_ENDPOINT` error instead of calling a non-existent route): admin bookings ledger (`GET /bookings`), POS/manual booking, refunds/cancellations, booking-level gate check-in (use `POST /tickets/check-in`), admin hold release, user directory (`GET /users`). See [`docs/API_SPEC.md`](../API_SPEC.md) §0 for the aligned quick map.

**Read order**

1. This compact map for a quick path/auth overview.
2. The relevant section of [Cinema_Ticket_Booking_API_Documentation.md](./Cinema_Ticket_Booking_API_Documentation.md) for fields and examples.
3. [API_SPEC_COMPARISON.md](./API_SPEC_COMPARISON.md) for original gaps and resolution status.

| File | Purpose |
| --- | --- |
| [Cinema_Ticket_Booking_API_Documentation.md](./Cinema_Ticket_Booking_API_Documentation.md) | Clean Markdown reference for the backend API (79 endpoints across auth/user, genres, classifications, auditoriums, catalog, seats, showtimes/schedule, CineLux admin, seat map/holds, bookings, payments, tickets; fields, examples, enums, status codes). |
| [Cinema_Ticket_Booking_API_Documentation.txt](./Cinema_Ticket_Booking_API_Documentation.txt) / [PDF](./Cinema_Ticket_Booking_API_Documentation.pdf) | Original supplied source files (unchanged). |
| [API_SPEC_COMPARISON.md](./API_SPEC_COMPARISON.md) | Backend vs frontend-spec gaps, conflicts, and defects. |

## Compact endpoint map

Auth: **Bearer** = `Authorization: Bearer {{access_token}}`; **CSRF** = `X-XSRF-TOKEN` from `GET /auth/csrf`.

| Module | Method | Path | Auth | Request → Response |
| --- | --- | --- | --- | --- |
| Auth | `GET` | `/auth/csrf` | — | → `{ headerName, parameterName, token }` |
| Auth | `POST` | `/auth/register` | — (CSRF exempt) | `{ name, email, password }` → response not documented |
| Auth | `POST` | `/auth/login` | — (CSRF exempt) | `{ email, password }` → `{ accessToken }` + refresh cookie |
| Auth | `POST` | `/auth/refresh` | cookie + CSRF | → `{ accessToken }` |
| Auth | `POST` | `/auth/logout` | cookie + CSRF | → response not documented |
| Auth | `POST` | `/auth/logout-all` | Bearer + cookie + CSRF | → response not documented |
| Auth | `POST` | `/auth/verify-email` | CSRF | `{ token }` → response not documented |
| Auth | `POST` | `/auth/resend-verification` | CSRF | `{ email }` → response not documented |
| Auth | `POST` | `/auth/forgot-password` | CSRF | `{ email }` → uniform `200`, body not documented |
| Auth | `POST` | `/auth/reset-password` | CSRF | `{ token, newPassword }` → response not documented |
| Auth | `GET` | `/users/me` | Bearer | → `{ id, name, email, role, enabled, createdAt }` |
| Auth | `PATCH` | `/users/me` | Bearer | `{ name? }` → response not documented |
| Auth | `PATCH` | `/users/me/password` | Bearer | `{ currentPassword, newPassword }` → response not documented |
| Genres | `GET` | `/genres` | — | → `[{ id, name, description }]` |
| Genres | `POST` | `/genres` | Bearer* | `{ name, description? }` → `201 { id, name, description }` |
| Genres | `GET` | `/genres/{id}` | — | path `id: integer` → `{ id, name, description }` |
| Genres | `PUT` | `/genres/{id}` | Bearer* | `{ name, description? }` → `200 { id, name, description }` |
| Genres | `DELETE` | `/genres/{id}` | Bearer* | → `204` |
| Seat holds | `POST` | `/seat-holds` | Bearer | `{ showtimeId: Long, seatIds: Long[] }` → `201 SeatHoldResponse[]` |
| Seat holds | `GET` | `/seat-holds/me` | Bearer | → response not documented |
| Seat holds | `GET` | `/seat-holds/group/{holdGroupId}` | Bearer | `holdGroupId: UUID` → response not documented |
| Seat holds | `DELETE` | `/seat-holds/group/{holdGroupId}` | Bearer | → `204` |
| Seat holds | `GET` | `/seat-holds/showtimes/{showtimeId}/unavailable-seats` | — | → `Long[]` (held/booked IDs) |
| Bookings | `POST` | `/bookings` | Bearer | `{ holdGroupId: UUID }` → `201 BookingResponse` (`PENDING_PAYMENT`) |
| Bookings | `GET` | `/bookings/me` | Bearer | → response not documented |
| Bookings | `GET` | `/bookings/me/{bookingId}` | Bearer | → response not documented |
| Booking items | `GET` | `/booking-items/booking/{bookingId}` | Bearer | → `BookingItemResponse[]` |
| Payments | `POST` | `/payments` | Bearer | `{ bookingId, paymentMethod, idempotencyKey }` → `201 PaymentQrResponse` |
| Payments | `GET` | `/payments/me/{id}` | Bearer | → response not documented |
| Payments | `POST` | `/payments/me/{id}/verify` | Bearer | → `PaymentStatusResponse` |
| Payments | `GET` | `/payments/me/booking/{bookingId}-seats` | Bearer | → response not documented; verify `-seats` suffix |
| Tickets | `GET` | `/tickets/me` | Bearer | → `[{ id, bookingItemId, checkedIn, checkedInAt }]` |
| Tickets | `GET` | `/tickets/{id}` | Bearer | → `{ id, bookingItemId, checkedIn, checkedInAt }` |
| Tickets | `GET` | `/bookings/{id}/tickets` | Bearer | → ticket array (example not documented) |
| Tickets | `GET` | `/tickets/{id}/qr` | Bearer | → binary PNG (`image/png`, `no-store`) |
| Tickets | `POST` | `/tickets/check-in` | Bearer (`STAFF`/`ADMIN`) | `{ ticketCode: "TKT-…" }` → check-in result |

\* Source marks genre mutation auth as `Optional* — Temporary dev access; intended ADMIN-only`; do not rely on optional auth in production.

## Essential contracts

- **IDs:** users, showtimes, seats, bookings, payments, tickets use numeric `Long`; `holdGroupId` is UUID; booking display code is `bookingCode` (`BK-YYYYMMDD-NNNN`).
- **Core purchase flow:** `POST /seat-holds` → `POST /bookings { holdGroupId }` → `POST /payments { bookingId, paymentMethod: "BAKONG_KHQR", idempotencyKey }` → `POST /payments/me/{id}/verify`.
- **BookingStatus:** `PENDING_PAYMENT | CONFIRMED | CANCELLED | EXPIRED`.
- **SeatHoldStatus:** `ACTIVE | RELEASED | EXPIRED | BOOKED`.
- **PaymentStatus:** `PENDING | SUCCESS | SUCCESS_LATE | FAILED | EXPIRED | REFUNDED`.
- **Roles:** `CUSTOMER | STAFF | ADMIN` (HS256 JWT).
- **Ticket check-in:** ticket code starts `TKT-` + 43 URL-safe Base64 chars; allowed from 30 minutes before showtime to 15 minutes after start; `STAFF`/`ADMIN`.
- **Still not in backend docs (mock-only, blocked in live mode):** admin bookings ledger, POS/manual booking, refunds, booking-level gate check-in, admin hold release, user directory. Dashboard metrics are derived from the documented admin showtime planner views. Confirm any future routes with `/v3/api-docs` before wiring them.
