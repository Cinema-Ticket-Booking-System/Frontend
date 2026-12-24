# Backend API Documentation vs `docs/API_SPEC.md`

**Review date:** 2026-12-16  
**Backend source:** [Cinema_Ticket_Booking_API_Documentation.txt](./Cinema_Ticket_Booking_API_Documentation.txt) / [PDF](./Cinema_Ticket_Booking_API_Documentation.pdf)  
**Clean backend reference:** [Cinema_Ticket_Booking_API_Documentation.md](./Cinema_Ticket_Booking_API_Documentation.md)  
**Compact agent entry point:** [README.md](./README.md)  
**Frontend contract reviewed:** [docs/API_SPEC.md](../API_SPEC.md)

Comparison rule: endpoints match only when both the HTTP method and the path are the same. "Not in backend docs" means absent from the supplied document; it does not prove the backend has no such route. The local backend (`/v3/api-docs`) was not running during this review, so schemas could not be cross-checked against OpenAPI.

## 0. Resolution status (2026-12-17 — 79-endpoint backend docs aligned)

The frontend REST layer (`src/services/api/*` + `src/services/cinemaService.js`) is aligned to the updated backend documentation. Mock mode remains the default and keeps its backend-shaped mocks for the documented purchase flow.

| Area | Status | Implementation |
| --- | --- | --- |
| Auth login hydration | ✅ Aligned | `loginWithBackend()` calls `POST /auth/login`, then `GET /users/me` with the returned token; auth response remains `{ accessToken }` |
| Reset password payload | ✅ Aligned | Wire payload is `{ token, newPassword }`; confirm-password is local UI validation only |
| Logout-all, verify-email, resend-verification, profile update/password change | ✅ Aligned | Service methods added; CSRF header attached to all documented CSRF-protected auth mutations; no dedicated UI screens yet |
| Genres & classifications | ✅ Aligned | Full documented CRUD: `GET /genres`, `GET/POST/PUT/DELETE /genres/{id}`, `GET /classifications`, `GET/POST/PUT/DELETE /classifications/{id}` (mock + live) |
| Auditoriums / layout | ✅ Aligned | `GET/POST/PUT/DELETE /auditoriums`, `GET /auditoriums/{id}/seat-layout`, `GET /catalog/auditoriums*`, `PUT /admin/auditoriums/{id}/layout` mapped to `LayoutRequest` |
| Movie catalog | ✅ Aligned | `GET /catalog/movies` (`status` + `search`, client-side extra filters) and `GET /catalog/movies/{id}` replace the undocumented `/movies` calls |
| Admin movies | ✅ Aligned | `POST /admin/movies`, partial `PUT /admin/movies/{id}` (status/archive included), `DELETE /admin/movies/{id}`, bulk `POST /admin/movies/import { movies }`; mapper emits documented `ARCHIVED`/scores/arrays |
| Showtime seat map & holds | ✅ Aligned | `GET /showtimes/{id}/seats` drives live seat map; `POST /showtimes/{id}/hold` / `/release` exposed; checkout keeps `POST /seat-holds` after resolving labels → numeric seat IDs via `GET /auditoriums/{id}/seat-layout` because bookings require the UUID `holdGroupId` |
| Showtimes / schedule | ✅ Aligned | Public `GET /showtimes`, `/showtimes/{id}`, `/schedule`; admin planner uses `GET/POST /admin/showtimes`, `GET /admin/showtimes/week`, partial `PUT /admin/showtimes/{id}`, `DELETE /admin/showtimes/{id}`; customer movie showtimes derived from public `GET /showtimes` |
| Seats CRUD | ✅ Aligned | `GET /seats`, `/seats/auditorium/{id}`, `/seats/{id}`, `POST /seats`, `POST /seats/bulk`, `PUT/DELETE /seats/{id}`, `DELETE /seats/auditorium/{id}` |
| Seat holds / bookings / payments / tickets | ✅ Aligned | Documented `seat-holds`, `bookings` (including `GET /bookings/me/{bookingId}`), `booking-items`, Bakong KHQR payments, tickets/QR and `POST /tickets/check-in` flows |
| Dashboard metrics | ✅ Derived live | `getDashboardMetrics()` builds its shape from documented `GET /admin/showtimes` + `GET /admin/showtimes/week`; no `/admin/dashboard/metrics` request |
| Documented mock backend | ✅ Added | `src/services/documentedMockBackend.js` mirrors Spring DTOs, numeric IDs, UUID `holdGroupId`, lifecycle, idempotency, protected QR, ticket check-in, persistence in localStorage |
| Admin ledger, POS, refunds, booking-level check-in, admin hold release, user directory | ⏸ Mock-only | Still undocumented; live calls reject with `501 UNSUPPORTED_LIVE_ENDPOINT` instead of hitting non-existent routes. Documented bookings hide refund actions (`canRefund: false`). |

**Known caveats:** backend runtime was not reachable during this alignment (`/v3/api-docs` probe returned no response), so contracts were aligned to the Markdown documentation only. The `GET /payments/me/booking/{bookingId}-seats` suffix is kept verbatim pending OpenAPI confirmation. Backend `/catalog/auditoriums*` returned 403 for ADMIN in the documented live test run; those service methods are wired but await a backend security fix. Mock IDs (`sess_101`, `mov_*`) remain legacy in mock mode; live responses use documented numeric/string IDs and the UI adapters normalize them.

## 1. Executive summary

| Check | Result |
| --- | --- |
| Endpoints documented by backend docs | **36** across 6 modules |
| Endpoints in `API_SPEC.md` endpoint index | **30** |
| Endpoints actually described in `API_SPEC.md` body | **32** (`POST /auth/forgot-password` and `POST /auth/reset-password` are described in §2.7–2.8 but omitted from the index) |
| Exact method + path overlap | **9** |
| Backend endpoints with no entry anywhere in `API_SPEC.md` | **27** (29 are absent from its index) |
| `API_SPEC.md` endpoints not in the supplied backend docs | **23** of its 32 |

**Verdict:** `API_SPEC.md` is a detailed frontend/mock and planned-integration contract, not an accurate description of the supplied backend API. Only auth/profile endpoints are close to compatible, and even those have response and request-field differences. Booking, seat-hold, payment, and ticket flows are structurally incompatible and need an adapter or contract redesign before live cutover.

Module coverage:

| Backend module | Backend endpoints | Exact overlap with `API_SPEC.md` | Missing from `API_SPEC.md` |
| --- | ---: | ---: | ---: |
| Auth & user | 13 | 8 | 5 |
| Genres | 5 | 0 | 5 |
| Seat holds | 5 | 0 | 5 |
| Bookings & booking items | 4 | 1 | 3 |
| Payments | 4 | 0 | 4 |
| Tickets | 5 | 0 | 5 |
| **Total** | **36** | **9** | **27** |

## 2. Backend endpoints missing from `API_SPEC.md`

These 27 endpoints exist in the supplied backend documentation but have no section or index row in `API_SPEC.md`.

| Module | Method | Path | What the frontend spec loses |
| --- | --- | --- | --- |
| Auth | `POST` | `/auth/logout-all` | Multi-device session revocation |
| Auth | `POST` | `/auth/verify-email` | Email verification with token |
| Auth | `POST` | `/auth/resend-verification` | Resend verification email |
| Auth | `PATCH` | `/users/me` | Update own display name |
| Auth | `PATCH` | `/users/me/password` | Change current password |
| Genres | `GET` | `/genres` | Public genre list with numeric IDs/descriptions |
| Genres | `POST` | `/genres` | Create genre |
| Genres | `GET` | `/genres/{id}` | Show one genre |
| Genres | `PUT` | `/genres/{id}` | Update genre |
| Genres | `DELETE` | `/genres/{id}` | Delete genre |
| Seat holds | `POST` | `/seat-holds` | Real hold creation with numeric IDs and `holdGroupId` |
| Seat holds | `GET` | `/seat-holds/me` | List own active/historical holds |
| Seat holds | `GET` | `/seat-holds/group/{holdGroupId}` | Fetch holds by group |
| Seat holds | `DELETE` | `/seat-holds/group/{holdGroupId}` | Release a hold group (`204`) |
| Seat holds | `GET` | `/seat-holds/showtimes/{showtimeId}/unavailable-seats` | Numeric unavailable seat IDs for a showtime |
| Bookings | `GET` | `/bookings/me` | List own bookings |
| Bookings | `GET` | `/bookings/me/{bookingId}` | Show one own booking |
| Booking items | `GET` | `/booking-items/booking/{bookingId}` | Seat line items for a booking |
| Payments | `POST` | `/payments` | Create Bakong KHQR payment with idempotency key |
| Payments | `GET` | `/payments/me/{id}` | Fetch own payment |
| Payments | `POST` | `/payments/me/{id}/verify` | Verify payment and confirm booking |
| Payments | `GET` | `/payments/me/booking/{bookingId}-seats` | List payment attempts for a booking (path suffix suspicious; see §5) |
| Tickets | `GET` | `/tickets/me` | List own tickets |
| Tickets | `GET` | `/tickets/{id}` | Show one own ticket |
| Tickets | `GET` | `/bookings/{id}/tickets` | Tickets for a booking |
| Tickets | `GET` | `/tickets/{id}/qr` | Protected binary PNG QR stream |
| Tickets | `POST` | `/tickets/check-in` | Staff/admin check-in by scanned `ticketCode` |

## 3. `API_SPEC.md` endpoints absent from the supplied backend docs

These 23 endpoints are documented as frontend calls but are not in the backend document. They may be mock-only, planned, or implemented but undocumented; verify with `/v3/api-docs` or backend controllers before wiring them.

| Area | Method | Path |
| --- | --- | --- |
| Users | `GET` | `/users` |
| Catalog | `GET` | `/movies` |
| Catalog | `GET` | `/movies/:id` |
| Catalog | `GET` | `/movies/:id/showtimes` |
| Seats | `GET` | `/showtimes/:id/seats` |
| Seats | `POST` | `/showtimes/:id/hold` |
| Seats | `POST` | `/showtimes/:id/release` |
| Bookings | `GET` | `/bookings` |
| Admin bookings | `POST` | `/admin/bookings/:id/verify-qr` |
| Admin bookings | `POST` | `/admin/bookings/:id/refund` |
| Admin bookings | `POST` | `/admin/bookings/:id/release` |
| Admin dashboard | `GET` | `/admin/dashboard/metrics` |
| Admin movies | `POST` | `/admin/movies` |
| Admin movies | `PUT` | `/admin/movies/:id` |
| Admin movies | `DELETE` | `/admin/movies/:id` |
| Admin movies | `POST` | `/admin/movies/import` |
| Auditoriums | `GET` | `/auditoriums` |
| Auditoriums | `PUT` | `/admin/auditoriums/:id/layout` |
| Admin showtimes | `GET` | `/admin/showtimes` |
| Admin showtimes | `GET` | `/admin/showtimes/week` |
| Admin showtimes | `POST` | `/admin/showtimes` |
| Admin showtimes | `PUT` | `/admin/showtimes/:id` |
| Admin showtimes | `DELETE` | `/admin/showtimes/:id` |

The supplied backend document has no movie catalog, showtime scheduling, auditorium, dashboard-metrics, admin-ledger, refund, or admin user-directory contract. That is a backend documentation gap as much as a frontend-spec gap.

## 4. Contract conflicts on the 9 overlapping endpoints

| Endpoint | Supplied backend docs | `API_SPEC.md` | Assessment |
| --- | --- | --- | --- |
| `POST /auth/login` | Returns `{ accessToken }`; sets HttpOnly refresh cookie; CSRF exempt | Expects access token plus `tokenType`, `expiresIn`, optional `refreshToken`, and **required `user`**; says login does not back-fill via `/users/me` | Backend response is much smaller. Current live code maps `data.user \|\| {}` and `AuthContext` calls `fetchMe()` when the token changes, so the spec text is stale, but login still depends on a follow-up `/users/me` for a real user object. |
| `POST /auth/register` | Accepts `name`, `email`, `password`; CSRF exempt; public cannot self-assign elevated role; **no response body documented** | Accepts same three fields; expects `201` with `{ id, name, email, role }`, then auto-login | Request aligns. Response status/shape is not confirmed by supplied docs (tracker says live `201 UserResponse` was verified). |
| `GET /auth/csrf` | Returns `headerName`, `parameterName` (`_csrf`), `token` | Returns `headerName`, `token` only | Minor omission of `parameterName`; client reads `headerName`/`token`. |
| `POST /auth/refresh` | Cookie + `X-XSRF-TOKEN`; returns `{ accessToken }` | Cookie + CSRF; returns `{ accessToken }`; optional Bearer | Compatible. |
| `POST /auth/logout` | Documents Cookie + `X-XSRF-TOKEN` + `Accept`; **no `Authorization` listed**; response not specified | Says **Bearer + CSRF**, no body, expects `204`/`200` | Extra Bearer is normally harmless, but auth column is inaccurate. Tracker says live logout returns `204`. |
| `POST /auth/forgot-password` | CSRF header + `{ email }`; uniform HTTP `200`; **body not specified** | CSRF header + `{ email }`; accepts `200`/`202`; expects `{ message }`; adds frontend reset URL, 900-second single-use token, mock `demoResetToken` | Request and anti-enumeration behavior match. Response body, `202`, URL, TTL, and single-use details are frontend assumptions/mock behavior not documented by backend. |
| `POST /auth/reset-password` | CSRF header + **`{ token, newPassword }` only**; response not specified | Sends **`{ token, newPassword, confirmPassword }`**; expects `{ message }`; documents `400`/`422` semantics | Extra `confirmPassword` is sent by current live code. Remove it from wire payload or confirm backend ignores unknown fields; a strict backend can reject it. |
| `GET /users/me` | Returns numeric `id`, `name`, `email`, `role`, `enabled`, `createdAt` | Returns string `id`, `name`, `email`, `role`, `phone`, `avatarUrl`, `cinePassBalance`; same object as login `user` | Backend has no documented `phone`, `avatarUrl`, or `cinePassBalance`; UI/mock shape is wider than real API. |
| `POST /bookings` | Accepts **only `{ holdGroupId }`** from `POST /seat-holds`; returns `201 BookingResponse` with numeric IDs, `bookingCode`, `totalAmount`, `currency`, `status: "PENDING_PAYMENT"`, `paymentDeadline`, timestamps | Sends `holdCode`, `showtimeId`, `seats`, account/customer/payment objects; expects `201 HydratedBooking` with `orderId`, `ticketCode`, `status: "CONFIRMED"`, seat/ticket/refund/gate maps | **Hard incompatibility.** Backend booking creation starts an unpaid booking; payment is a separate `/payments` flow. |

## 5. Cross-cutting model mismatches

| Area | Supplied backend docs | `API_SPEC.md` |
| --- | --- | --- |
| Identifiers | Numeric `Long` IDs for users, showtimes, seats, bookings, payments, tickets; `holdGroupId` is a UUID; `bookingCode` is display code | String IDs/slugs such as `sess_101`, seat IDs `B9`, `BK-88520`, `mov_dune_p2`; path params often treated as strings |
| Booking lifecycle | `PENDING_PAYMENT`, `CONFIRMED`, `CANCELLED`, `EXPIRED` | `CONFIRMED`, `HELD`, `CHECKED_IN`, `REFUNDED` |
| Seat holds | `POST /seat-holds` returns an array of per-seat holds with `holdGroupId`, `status`, `expiresAt`; release is `DELETE /seat-holds/group/{holdGroupId}` | `POST /showtimes/:id/hold` returns `{ holdCode, showtimeId, seatIds, expiresInSeconds }`; release is `POST /showtimes/:id/release` with seat IDs |
| Payment | Separate Bakong KHQR flow: `POST /payments` → `qrString` / `qrImageBase64` / `md5` / `expiresAt`; poll `POST /payments/me/{id}/verify`; payment statuses `PENDING`, `SUCCESS`, `SUCCESS_LATE`, `FAILED`, `EXPIRED`, `REFUNDED` | No payment endpoints. Embeds simulated card/cash/wallet/CinePass `payment` object in `POST /bookings` and expects immediate `CONFIRMED` |
| Tickets / QR | Tickets are separate resources (`id`, `bookingItemId`, `checkedIn`, `checkedInAt`); QR is a protected binary PNG from `GET /tickets/{id}/qr`; ticket code starts `TKT-` + 43 URL-safe Base64 chars | Tickets and QR passes hydrated inside bookings; local `ticketCode` like `TCK-88520-IMX`; QR generated/customized client-side per seat |
| Gate check-in | `POST /tickets/check-in { ticketCode }`, `STAFF`/`ADMIN`, once per ticket inside 30 min before to 15 min after start; response is ticket check-in result | `POST /admin/bookings/:id/verify-qr { turnstile, seatId }`; per-seat gate/refund maps stored on hydrated booking; role `STAFF` mapped to UI `scanner` |
| Genres | First-class resource with numeric `id`, `name`, `description`; full CRUD | Movies carry `genres: string[]`; no genre endpoints; genre telemetry is client-derived |
| Refunds/cancellations | Only `CANCELLED` booking status and `REFUNDED` payment status documented; no refund/release admin endpoints in supplied docs | Admin refund/release endpoints, per-seat refunds, `REFUNDED` booking status, and custom error messages documented in detail |

## 6. Defects and gaps in the supplied backend documentation

1. **Corrupted environment row:** `refresh_cookie` contains an unrelated long URL/token appended to the placeholder. The extracted Markdown replaces it with `<HttpOnly-refresh-cookie>`; the source file still contains the corrupted value.
2. **Suspicious payment path:** `GET /payments/me/booking/{bookingId}-seats` ends in `-seats`, although its description says "List payments for booking". Confirm whether the real route drops `-seats` before coding.
3. **Optional genre authorization:** `POST /genres`, `PUT /genres/{id}`, and `DELETE /genres/{id}` mark Bearer auth as `Optional* — Temporary dev access; intended ADMIN-only`. This is an authorization risk, not a final permission contract.
4. **Incomplete response contracts:** 16 endpoints have no response body/example (some only specify `200`/`204`): `POST /auth/register`, `POST /auth/logout`, `POST /auth/logout-all`, `POST /auth/verify-email`, `POST /auth/resend-verification`, `POST /auth/forgot-password` (status only), `POST /auth/reset-password`, `PATCH /users/me`, `PATCH /users/me/password`, `GET /seat-holds/me`, `GET /seat-holds/group/{holdGroupId}`, `GET /bookings/me`, `GET /bookings/me/{bookingId}`, `GET /payments/me/{id}`, `GET /payments/me/booking/{bookingId}-seats`, and `GET /bookings/{id}/tickets`.
5. **Missing entire UI domains:** no documented movie catalog, showtime, auditorium/layout, admin dashboard, admin bookings/refunds, or user directory endpoints although `API_SPEC.md` expects them.
6. **Extraction artifacts in `.txt`/PDF:** mixed CR/CRLF/LF line endings collapse table cells when read line-by-line, response headings contain mojibake arrows/replacement characters, and repeated `Page | 1` footers appear at the end. The extracted Markdown cleans these; original files are unchanged.

## 7. Defects and omissions inside `docs/API_SPEC.md`

- The title/introduction presents it as the backend contract for "all 30 REST calls"; in reality most sections specify mock JSON stores/service derivations, and the live service methods currently call these planned paths directly.
- The endpoint index omits `POST /auth/forgot-password` and `POST /auth/reset-password` even though both are described in §2.7–2.8 and called by live code.
- It hard-codes an immediate `CONFIRMED` booking with `ticketCode`, per-seat gate/refund maps, and embedded payment details; this cannot represent the documented `PENDING_PAYMENT → payment/KHQR verify → CONFIRMED → ticket check-in` flow.
- It sends `confirmPassword` to `/auth/reset-password`, while backend docs list only `token` and `newPassword`.
- It presents many backend-unconfirmed response fields, status codes, error strings, and TTLs as settled (notably forgot/reset password, catalog telemetry, admin dashboard metrics, audit/refund behavior, and all `HydratedBooking` fields).
- Mock role names (`admin`, `scanner`, `customer`) and service casing are mixed with backend roles (`ADMIN`, `STAFF`, `CUSTOMER`); client conversion is expected but enum/status assumptions still differ.

## 8. Recommended integration path

1. **Stop treating `API_SPEC.md` as authoritative for live backend calls.** Use the extracted backend reference for documented routes and fetch `/v3/api-docs` or backend controllers to fill the 16 missing response contracts and confirm the suspicious payment path.
2. **Reconcile the customer purchase flow to the backend's actual state machine:** numeric showtime/seat IDs → `POST /seat-holds` → persist `holdGroupId` → `POST /bookings { holdGroupId }` → `POST /payments` with `BAKONG_KHQR` + idempotency key → display `qrImageBase64` → verify via `POST /payments/me/{id}/verify` → list tickets → `GET /tickets/{id}/qr`; gate uses `POST /tickets/check-in` with scanned `ticketCode`.
3. **Adapt or extend the UI/service layer:** add status mappings for `PENDING_PAYMENT`, `EXPIRED`, `CANCELLED`, payment statuses, and separate tickets/items; either replace mock-only hydrated fields with server view models or mark them mock-only.
4. **Reconcile auth contracts:** remove `confirmPassword` from the live reset request (or verify with backend), document the login `accessToken` → `GET /users/me` hydration accurately, align logout headers, and add documented profile/change-password/verification/logout-all flows where the UI needs them.
5. **Track undocumented UI endpoints separately:** `/movies`, `/showtimes`, `/auditoriums`, `/admin/*`, `/users`, refund/release routes need backend confirmation and a written contract before removing mock fallbacks.
