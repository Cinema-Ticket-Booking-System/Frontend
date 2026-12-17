# Backend API Docs — Agent Entry Point

Base URL: `http://localhost:8080/api/v1`

**Implementation status (2026-12-16):** the documented backend flows are now implemented in `src/services/cinemaService.js` with a backend-shaped mock in `src/services/documentedMockBackend.js`:
- Auth/profile (documented routes including login → `/users/me` hydration, logout-all, verify/resend, profile update, password change; reset-password sends only `{ token, newPassword }`).
- Seat holds (`POST /seat-holds`, group get/release, unavailable seats).
- Bookings (`POST /bookings { holdGroupId }`, `/bookings/me`, `/booking-items/booking/{id}`).
- Bakong KHQR payments (`POST /payments`, get, verify, list for booking).
- Tickets (`/tickets/me`, `/tickets/{id}`, `/bookings/{id}/tickets`, protected PNG `/tickets/{id}/qr`, `POST /tickets/check-in`).
- Movie catalog/admin CRUD from the running OpenAPI doc (`GET /movies` paged, `GET /movies/{id}`, `POST /movies`, `PUT /movies/{id}`, `PATCH /movies/{id}/status`, `DELETE /movies/{id}`), plus lookups `GET/POST /genres` and `GET/POST /classifications`; `movieMappers.js` maps `MovieRequest`/`MovieResponse` (`description`, `movieScore` 0–10, `dcpStatus`, `classificationId`, `genreIds[]`) to the UI `Movie` shape.

Undocumented/remaining legacy modules (showtimes, auditoriums, admin dashboard/ledger/refunds) stay on the existing mock/legacy implementations. See [`docs/API_SPEC.md`](../API_SPEC.md) §0 for the aligned quick map.

**Read order**

1. This compact map for a quick path/auth overview.
2. The relevant section of [Cinema_Ticket_Booking_API_Documentation.md](./Cinema_Ticket_Booking_API_Documentation.md) for fields and examples.
3. [API_SPEC_COMPARISON.md](./API_SPEC_COMPARISON.md) for original gaps and resolution status.

| File | Purpose |
| --- | --- |
| [Cinema_Ticket_Booking_API_Documentation.md](./Cinema_Ticket_Booking_API_Documentation.md) | Clean Markdown extraction of the backend document (36 endpoints, fields, examples, enums, status codes). |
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
- **Not in supplied backend docs:** movie catalog, showtimes, auditoriums, dashboard metrics, admin bookings/refunds, user directory. Confirm those with `/v3/api-docs` or backend controllers before live integration.
