# API Integration Progress

- **Project:** CineLux Cinema Ticket Booking System — React frontend
- **Last updated:** 2026-12-17
- **Google Sheet task truth:** [API Integration Roadmap tab](https://docs.google.com/spreadsheets/d/1n_91on4gb-CKNwX8X_k8Yg1P_7hSlfo8hfW_f7Uqisk/edit#gid=1611766547) in [CineLux React.js Frontend Task Tracker](https://docs.google.com/spreadsheets/d/1n_91on4gb-CKNwX8X_k8Yg1P_7hSlfo8hfW_f7Uqisk/edit). Seeded and verified 2026-12-16 with all 39 API tasks. The legacy `API Integration Tracker` tab (`API-01`–`API-13`) is preserved separately.
- **Integration guide:** live API base `/api/v1` served through the Vite dev proxy (`VITE_API_PROXY_TARGET`, staging backend) or `VITE_API_BASE_URL` for remote HTTP builds; backend reference `docs/api/Cinema_Ticket_Booking_API_Documentation.md`; frontend/mock contract `docs/API_SPEC.md`; prior gap analysis `docs/api/API_SPEC_COMPARISON.md`.
- **Current assignment:** API-008 implemented and in REVIEW (memory-only live access JWT, legacy key purge, single-flight cookie+CSRF refresh, isolated mock session). Showtime/schedule/seat-map/payment endpoint mapping hardened against the staging runtime OpenAPI and in REVIEW: admin planner derived from public `/showtimes` + `/auditoriums` + `/schedule`; full `ShowtimeRequest` create/update; live seat map from showtime + auditorium + seat layout + unavailable seats; runtime `KHQR` payment method and `/payments/me/booking/{bookingId}` path. Staging currently has 0 showtimes/auditoriums, so data-dependent UI flows await fixtures. No packages added; no mocks removed. Reload restoration remains API-010.

## 1. Status Dashboard

| Field | Value |
| --- | --- |
| Overall status | API-001 audit complete; API-008 and showtime/schedule/seat/payment endpoint mappings implemented and awaiting review |
| Sheet sync | `API Integration Roadmap` tab updated 2026-12-17: `API-008` REVIEW; `API-002` BLOCKED → REVIEW; `API-018` BLOCKED → REVIEW; `API-019` PENDING → REVIEW; `API-020` BLOCKED → REVIEW; `API-021` BLOCKED → REVIEW; `API-026` PENDING → IN PROGRESS; `API-003` stays BLOCKED with runtime gap notes; `API-023`/`API-024`/`API-025` notes refreshed. 39 tasks, 12 columns (`Task ID`, `Phase`, `Title`, `Status`, `Dependencies`, `Objective`, `Scope`, `Likely Files`, `Implementation Steps`, `Acceptance Criteria`, `Testing Instructions`, `Notes`) |
| Current phase | Phase 2 — API Infrastructure, with Phase 5 endpoint mapping in REVIEW |
| Current task | API-008 + showtime/schedule/seat/payment endpoints — implemented, in REVIEW awaiting review and staging fixtures |
| Completed in this assignment | API-008 implementation (live auth transport and token lifecycle hardening); endpoint mapping for API-002/018/019/020/021; partial API-026 payment contract fix; API-001/API-004 planning remain COMPLETED |
| Baseline already in repository | Partial auth/REST plumbing and a backend-shaped mock/flow adapter exist; they are **not** accepted as completed integration by this audit |
| Pending tasks | 20 |
| In progress tasks | 1 (`API-026`) |
| Blocked tasks | 2 (`API-003`, `API-017`) |
| Review tasks | 14 (`API-002`, `API-005`, `API-006`, `API-007`, `API-008`, `API-011`, `API-018`, `API-019`, `API-020`, `API-021`, `API-023`, `API-024`, `API-031`, `API-033`) |
| Task totals | 39 total: 2 COMPLETED (API-001 + absorbed API-004), 14 REVIEW, 1 IN PROGRESS, 2 BLOCKED, 20 PENDING |
| New live integrations accepted this assignment | API-008 live auth lifecycle verified against local backend; showtime/schedule/seat-map/payment endpoint mappings verified against staging runtime OpenAPI and a 25-case mocked service harness; staging public data is empty so live data flows are not yet accepted |
| Recommended next task | **API-009 — CSRF bootstrap and cookie lifecycle** (see §12); seed staging auditorium/showtime data to finish live verification of API-018–021 |
| Backend runtime verification | Staging runtime via Vite proxy 2026-12-17: `/v3/api-docs` returns 58 paths / 66 schemas (local runtime earlier returned 57/64; staging only adds `/api/v1/images`). Public `GET /health` 200; `GET /showtimes` 200 `[]`; `GET /auditoriums` 200 `[]`; `GET /schedule?from=today&to=today` 200 with valid `timelineWindow`/`days`. Protected probes without token return 401 for hold/booking/payment/seat-hold routes. Staging `GET /auditoriums/{missing}` returns 500 instead of 404. Local runtime earlier exposed the live auth lifecycle; it is now offline and not used. |
| Lint baseline | `npm run lint`: exit code 0; 1 warning, 0 errors (CheckoutPage polling effect dependency); `npm run build:http`: pass |

> Task statuses describe the integration roadmap, not the state of unrelated product tasks in `docs/TASK_TRACKER.md`. REVIEW marks code already present before this audit that still needs review/correction; it is not an API-001 completion claim. Product task rows in `docs/TASK_TRACKER.md` were not changed; only a pointer to this roadmap/tab was added.

## 2. Executive Summary

This is **not a greenfield integration**. The repository already contains:

1. Vite dev proxy and Axios client with credentials, Bearer injection, CSRF fetch and single-flight refresh/replay.
2. Auth service/context for login, registration, logout, password recovery and some service-only account methods.
3. `documentedMockBackend.js`, an in-browser backend-shaped mock covering holds → pending booking → KHQR → verify → tickets → check-in.
4. `cinemaService.js` methods for all 36 documented backend routes, with mock/REST branches for documented flows.

However, REST mode is **not safe to treat as an integrated application** yet:

- The access JWT is persisted in `localStorage`/`sessionStorage`, directly contradicting the required in-memory-only design.
- `getSeatMap()` always returns generated mock data, even when REST mode is enabled.
- Catalog, cinema/theater, auditorium/layout, showtime, dashboard, admin ledger, bulk import, refunds and POS flows call undocumented routes or send incompatible legacy payloads.
- Live customer catalog IDs (`sess_*`, `mov_*`, seat labels such as `A1`) do not satisfy backend `Long` showtime/seat IDs. The numeric mapping exists only in mock mode.
- Checkout's payment attempt key and verification loop do not meet payment-safety requirements.
- My Tickets can present `PENDING_PAYMENT` items as paid passes and render a client-generated QR when no server ticket/QR exists.
- Route RBAC allows `scanner` UI role onto every `/admin/*` management screen although backend permissions are narrower.

The safest path is to first correct auth transport/session security, then harden booking/payment/ticket state handling that can be tested from the documented contract, while keeping legacy mocks intact. Catalog-dependent live flows remain blocked until the backend publishes those contracts.

## 3. Project Architecture Audit

### 3.1 Stack and tooling

| Area | Finding |
| --- | --- |
| Framework/build | React 19 + Vite 8 (`@vitejs/plugin-react`) |
| Language | JavaScript/JSX only; no TypeScript or `tsconfig` found |
| Styling | Tailwind CSS 4 via `@tailwindcss/vite`, dark CineLux tokens in source |
| Routing | `react-router-dom` 7; `BrowserRouter`, or `HashRouter` for `file:` protocol |
| Global state | Mainly local `useState`/`useEffect`; Auth React Context for session |
| Server state | TanStack Query 5 provider mounted, but no `useQuery`/`useMutation` usage found in pages/components; all screens manually fetch |
| HTTP | Axios instance in `src/services/apiClient.js` |
| QR / scanning | `qrcode.react` (SVG), `qrcode` (mock/data URL), `jsqr` plus BarcodeDetector fallback for camera scanning |
| Icons | `lucide-react` |
| Lint | ESLint 10 flat config; script `npm run lint` |
| Tests/typecheck | No unit/integration test runner, no test/spec files, no typecheck script |
| Google Sheets bot | Node scripts under `scripts/gsheets/`; not part of browser API integration |

### 3.2 Routing and access

Routes in `src/App.jsx`:

| Route | Screen / component | Current access behaviour |
| --- | --- | --- |
| `/login`, `/forgot-password`, `/reset-password` | Auth pages | Public AuthLayout |
| `/`, `/movies`, `/now-showing`, `/coming-soon` | `MovieCatalogPage` | Public customer layout |
| `/movies/:id` | `MovieDetailsPage` | Public customer layout |
| `/showtimes/:id/seats` | `SeatSelectionPage` | Public until hold request; hold requires auth |
| `/checkout` | `CheckoutPage` | Page redirects to `/login` with `state.from` when not authenticated |
| `/my-tickets` | `MyTicketsPage` | Page redirects to `/login` with `state.from` when not authenticated |
| `/dev/seat-grid`, `/dev/movie-cards` | Preview pages | Public dev previews |
| `/admin` | Redirect to `/admin/dashboard` | `ProtectedRoute allowedRoles={["admin","scanner"]}` |
| `/admin/dashboard`, `/admin/movies`, `/admin/auditoriums`, `/admin/showtimes`, `/admin/bookings` | Admin management screens | Same guard: both `admin` and `scanner` allowed on all screens |
| `/admin/settings` | `Placeholder` | Same guard, no functional settings screen |
| `*` | Redirect `/` | Fallback |

Role mapping in `cinemaService.js`: backend `ADMIN → admin`, `STAFF → scanner`, `CUSTOMER → customer`. UI role guards are convenience only; backend authorization must remain authoritative. Documented STAFF permissions are narrower than the management screens currently exposed to `scanner`.

### 3.3 Data and session flow

- `src/main.jsx` mounts `QueryClientProvider` with `src/services/queryClient.js` (stale 30 s, no window-focus refetch, no retries on 4xx, mutations never retry). `src/lib/queryClient.js` is an unused duplicate with a different retry implementation.
- `AuthProvider` initializes from `readStoredSession()` (Web Storage), revalidates via `cinemaService.fetchMe()` only when not mock and a stored token exists, and exposes `login`, `register`, `logout`, user/token/role/isAuthenticated.
- Checkout persists hold/pending-payment convenience data in `sessionStorage` (`cinelux_active_hold`, `cinelux_pending_payment`). These are not auth tokens, but contain booking/payment information and must not substitute for server authority.
- Pages generally use `useEffect` with a local `active/cancelled` flag and `loading/error` state. No shared query cache invalidation exists, so auth/account changes do not automatically isolate or refresh page data.
- Backend JSON errors `{timestamp,status,error,message}` are normalized by `normalizeApiError`; service wrappers often turn them into plain `Error` with `cause`, preserving display message but sometimes losing typed fields.

### 3.4 Existing HTTP/auth mechanics (inspection only)

| Mechanism | Current implementation | Gap / risk |
| --- | --- | --- |
| Base URL | `VITE_API_BASE_URL`; dev localhost or missing becomes `/api/v1`, Vite `/api` proxy targets `VITE_API_PROXY_TARGET || http://localhost:8080`; production fallback `http://localhost:8080/api/v1` | Works-in-code baseline only; not runtime-verified. Production fallback is localhost unless configured. Proxy strips Origin/Referer for cookie compatibility. |
| Credentials/cookies | `withCredentials: true`, `xsrfCookieName: "XSRF-TOKEN"`, `xsrfHeaderName: "X-XSRF-TOKEN"` | Refresh token is cookie-managed on real backend; JS never stores real refresh token. CSRF token retrieval/attachment overlaps Axios built-in XSRF handling and needs one canonical verified approach. |
| Request auth | Request interceptor reads token from Web Storage and adds Bearer if absent | Violates memory-only requirement; token state can go stale across storage/context. |
| CSRF | `fetchCsrfToken()` calls bare Axios `GET /auth/csrf`; returns cached `{headerName,token}`; request interceptor attaches header to write requests whose URL is in auth list | Module-lifetime cache, no invalidation/rotation handling, no single-flight; CSRF is attached via URL `.includes()` checks rather than a precise protected route set. |
| 401 refresh | Response interceptor: one retry flag `__cineluxRetried`; excludes auth endpoints; refreshes via bare Axios `POST /auth/refresh` with cookie+CSRF; single shared promise; updates storage; replays once | Stores refreshed JWT in Web Storage; refresh requires existing stored token (`Boolean(readAccessToken())`) so cookie-only bootstrap on reload cannot work; CSRF cache stale risk; rejected refresh reports original request error; `clearSession` + expired event only. |
| Refresh/session event | `notifyAuthSession({reason:"expired"})`; `AuthContext` clears state on any event | No refreshed-token synchronization into React state; future multi-tab/logout coordination not implemented. |
| Logout | `AuthContext.logout()` clears local state first, then `cinemaService.logout()`; service catches server error and clears again | Server revocation failure leaves HttpOnly refresh cookie; reload could re-establish session or cookie handling is inconsistent. User gets no degraded warning. |
| TanStack errors | `queryClient.js` checks `error.status` 4xx non-retry | Mapped errors usually have `status`; raw Axios errors in unused lib client check `error.response.status`. No pages use it yet. |

### 3.5 Environment and source-of-truth observations

- `.env.example` documents `VITE_USE_MOCK_API=true`, `VITE_API_BASE_URL=/api/v1`, `VITE_API_PROXY_TARGET=http://localhost:8080` and server-only Sheets variables. No `.env` file was read during this audit.
- Mock is default: `USE_MOCK_API = import.meta.env.VITE_USE_MOCK_API !== "false"`. Any value other than literal string `"false"` (including accidental `"FALSE"` or `"0"`) remains mock.
- Backend doc is supplied as extracted Markdown plus `.txt`/PDF. Prior `docs/api/API_SPEC_COMPARISON.md` notes source extraction cleanup; this audit used the Markdown reference.
- `docs/API_SPEC.md` §0 and `docs/ai/contracts.md` describe newer aligned mock/service flows, but legacy sections and actual code differ in places; this mapping records actual code findings.

## 4. Existing Mock Services and Data Inventory

### 4.1 JSON fixtures (`src/data/`)

| File | Observed contents | Role |
| --- | --- | --- |
| `movies.json` | 15 titles: 4 `NOW_SHOWING`, 11 `COMING_SOON` | Legacy catalog source; enriched in service with halls/screenings/occupancy/gross/next screening |
| `halls.json` | 3 halls: IMAX Grand Theater, VIP Lux Lounge, Standard Screen 3 | Legacy auditorium/layout source; capacity, pricing, matrices, derived totals |
| `showtimes.json` | 7 days, `2026-12-05` through `2026-12-11` | Legacy rolling schedule by day/hall/session; dates are already historical relative to audit date |
| `bookings.json` | 10 seeded bookings: 3 `CHECKED_IN`, 3 `CONFIRMED`, 2 `HELD`, 2 `REFUNDED` | Legacy hydrated ledger fixture |
| `users.json` | 4 demo users: 2 customer, 1 scanner, 1 admin; includes mock passwords/tokens | Demo auth/directory only; never a source of real credentials |

### 4.2 Mock behavior inside `src/services/cinemaService.js`

- Approximately 2,836 lines, one central service object combining imports, legacy derivation, adapters and methods. No separate repository/hook layer.
- Seeded mock seat inventory is generated deterministically from session ID and base price, with sold/held/blocked arrays, then overlaid with mock booking state. It is not backend data.
- Mock movie CRUD mutates imported array objects in memory; registered mock users and legacy runtime bookings persist to localStorage keys; password reset mock tokens and active checkout state use browser storage.
- Mock seats/holds mapping: only in mock mode, catalog labels/showtime IDs are mapped to numeric backend-shaped IDs and UUID hold groups. Live mode lacks this mapping because real IDs must come from real APIs.
- `toLong(value)` converts finite/numeric strings to Number but passes other strings through; it is not a backend ID adapter.
- `toListPayload(data)` accepts array, `{content}`, `{data}`, `{items}`, null → `[]`, or wraps a single object. It is a permissive guess, not a verified response contract.
- Mock payment may issue QR-like strings/data URLs generated locally; verification in mock mode explicitly settles to SUCCESS. This is acceptable only as clearly labeled mock behavior and must never occur in REST mode.

### 4.3 Documented-flow mock (`src/services/documentedMockBackend.js`)

- LocalStorage key `cinelux_documented_backend_v1`; Spring-like DTOs and numeric IDs; UUID hold groups; 300 s holds; payment TTL 15 min; idempotent payment map keyed by user + idempotency key; explicit verify settles mock payment and creates tickets; ticket codes `TKT-` + URL-safe Base64.
- Used by `cinemaService` in mock mode for holds, booking creation/list hydration, payments, tickets and check-in. Legacy catalog/admin/refund/POS modules stay on old mocks.
- Not a security boundary: all state lives in the browser; backend remains authoritative for real holds, payments, tickets and check-in.
- Existing docs say it is retained intentionally; API-001 leaves it untouched.

## 5. Feature Inspection Findings

### 5.1 Customer

| Area | Existing behavior | Integration finding |
| --- | --- | --- |
| Auth UI | Login/register tabs, demo role fill, forgot/reset pages | Register/login REST baseline exists. Live token storage and logout failure handling need correction. No verify-email/resend page, profile edit or change-password screen. |
| Catalog (`MovieCatalogPage`) | Fetches `getMovies()` + `getShowtimes()` in parallel; filters status/genre/format/rating and merges sessions by movie | Live schedule joins `/schedule`, `/showtimes`, and `/auditoriums`; seat availability remains explicitly unknown until the live seat-map contract exists. |
| Movie details (`MovieDetailsPage`) | Fetches movie + showtimes; date changes refetch; request sequence guard | Live `/movies/{id}/showtimes` DTOs are grouped by Cambodia-local date and auditorium; no seat availability is inferred. |
| Seat selection (`SeatSelectionPage`) | `getSeatMap(id)` → `holdSeats(id, selectedSeatIds)` → navigate `/checkout` with mock seat objects and hold response | `getSeatMap` always mock. Live hold would send catalog `sess_*` and labels such as `A1` rather than backend Long IDs. Untrusted mock price/total would be shown next to real hold attempt. |
| Checkout (`CheckoutPage`) | Restores hold from router state/sessionStorage; creates booking `{holdGroupId}` if needed; creates Bakong KHQR payment; displays QR; manual verify and REST auto-poll every 5s; terminal status handling; expiry display; release hold on expiry before booking; "Load Demo Hold" shortcut | Booking/payment request shapes largely follow documented flow. Key gaps: per-call idempotency key not persisted with attempt before dispatch; retries can create new attempts; polling repeats state-changing verify without single-flight/bounds/backoff/abort; demo shortcut remains in live UI; totals before booking come from mock seat prices; no `qrString` fallback; expiry/failure recovery not fully backed by documented endpoints. |
| My Tickets (`MyTicketsPage`) | Fetches own bookings + movies; splits upcoming/past; renders per-seat BoardingPassCard; loads protected QR via ticket ID; supports local wallet JSON download, print, per-seat cancel UI | Upcoming includes `PENDING_PAYMENT`; active pass UI can show paid amount and locally generated QR with no issued ticket. Ticket hydration failures can be hidden as empty arrays. Refund/cancel has no documented backend API and canRefund false is relied upon to hide action. Movie metadata for real numeric showtimes lacks backend join. |

### 5.2 Scanner / Staff

| Area | Existing behavior | Integration finding |
| --- | --- | --- |
| Admin access | `scanner` role allowed on all `/admin/*` screens | Backend documents STAFF check-in plus view permissions, not admin CRUD; UI should restrict management actions/routes to documented capabilities. Backend must enforce. |
| Gate scanner (`GateScannerModal`) | Camera BarcodeDetector/jsQR + manual code; resolves against loaded ledger; unmatched valid-format `TKT-...` in REST mode calls backend check-in directly | Direct scanned-code REST path uses documented `POST /tickets/check-in {ticketCode}` and surfaces backend result/errors. Camera stops on unmount. |
| Gate ledger context | Parent `AdminBookingsPage` loads `getBookings()` (REST `/bookings`, undocumented) and expects legacy hydrated rows | Staff cannot rely on backend-provided all-bookings list; if `/bookings` fails, screen error; local scan audit trail only in React state, not server-persisted. |
| Legacy booking-level admission | `admitBooking` uses ticket entries for documented mock rows; otherwise `checkInBooking` REST `/admin/bookings/:id/verify-qr` | Undocumented legacy path must not be used live for real rows. No need for per-order admission when backend validates each ticket. |

### 5.3 Admin

| Area | Existing behavior | Integration finding |
| --- | --- | --- |
| Dashboard | `getDashboardMetrics({date})`, local date/filter/table views | Mock-derived KPIs/turnstile/occupancy. REST route undocumented; raw response would not match expected derived UI model. |
| Movies | Fetch catalog; local filters/pagination; create/update/delete/bulk import service calls | All admin CRUD routes undocumented. Genres stored as free-form strings in mock; no first-class genre API integration. |
| Auditoriums | Fetch halls, canvas/seat-layout editor, save matrix/tiers/seats via `updateHallLayout` | `/auditoriums` and `/admin/auditoriums/:id/layout` undocumented. Frontend-contract marks ADMIN, but backend roles for such routes unavailable. |
| Showtimes | Fetch day/week + movies; create, reschedule, price update and cancel via live showtime endpoints; mock-only advanced controls remain available | `/schedule`, `/showtimes`, `/movies/{id}/showtimes`, and `/auditoriums` verified against backend source and local responses. Live occupancy/revenue, seat maps, publish, refunds, restore, VIP reserve and configurable buffers remain unsupported; write failures are surfaced. |
| Bookings/orders | Fetches `getBookings`, `getMovies`, dashboard metrics; filters/stats; inspector; gate modal; refund/release/POS handlers; resend pass local toast; CSV export local | Ledger/refund/release/POS endpoints undocumented or incompatible. Documented booking rows hide refund (`canRefund:false`) but raw legacy live calls remain reachable for other rows. Resend does nothing server-side. |
| Settings | Placeholder | No settings/users UI or secure access-control API documented. |

## 6. Contract Comparison Summary

### 6.1 Supplied backend documentation: 36 endpoints in 6 areas

| Module | Count | Endpoint families |
| --- | ---: | --- |
| Auth/user | 13 | `/auth/csrf`, `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/logout-all`, `/auth/verify-email`, `/auth/resend-verification`, `/auth/forgot-password`, `/auth/reset-password`, `/users/me` GET/PATCH, `/users/me/password` PATCH |
| Genres | 5 | `/genres` GET/POST, `/genres/{id}` GET/PUT/DELETE |
| Seat holds | 5 | `POST /seat-holds`, `GET /seat-holds/me`, `GET /seat-holds/group/{holdGroupId}`, `DELETE /seat-holds/group/{holdGroupId}`, `GET /seat-holds/showtimes/{showtimeId}/unavailable-seats` |
| Bookings/items | 4 | `POST /bookings`, `GET /bookings/me`, `GET /bookings/me/{bookingId}`, `GET /booking-items/booking/{bookingId}` |
| Payments | 4 | `POST /payments`, `GET /payments/me/{id}`, `POST /payments/me/{id}/verify`, `GET /payments/me/booking/{bookingId}-seats` |
| Tickets | 5 | `GET /tickets/me`, `GET /tickets/{id}`, `GET /bookings/{id}/tickets`, `GET /tickets/{id}/qr`, `POST /tickets/check-in` |

### 6.2 Prior comparison vs current inspection

`docs/api/API_SPEC_COMPARISON.md` reports 9 exact method+path overlaps out of 32 described frontend spec endpoints (30 indexed; forgot/reset omitted from index). It states original `API_SPEC.md` planned booking/hold/payment/ticket flows incompatible with backend, then documents later mock/flow alignment in `cinemaService`.

Current inspection confirms:

- All 36 documented routes have some corresponding method/branch in `cinemaService` (at least as a wrapper), but presence of a method is not proof of correct UI integration or runtime response shape.
- Several 36 are service-only/unwired: logout-all, verify-email, resend-verification, update-profile, change-password, genre methods (none), own/group hold lookups, unavailable seats (UI), self ticket list/detail, get payment, list payment attempts, booking detail by ID.
- REST routes not in backend docs still appear in `cinemaService` legacy branches: `/users`, `/admin/movies*`, `/admin/dashboard/metrics`, `/admin/auditoriums/*`, `/bookings` GET, `/admin/bookings/*` verify/refund/release. Calling them can produce 404/401/403 or unvalidated shapes; they must remain mock-only until contract exists. Showtime reads/writes now use the implemented `/schedule`, `/showtimes`, and `/movies/{id}/showtimes` routes.
- `docs/API_SPEC.md` header acknowledges legacy sections are mock-only, but some code still chooses those REST branches when mock is disabled. The comparison's "hard incompatibility" warnings still apply to legacy POS/manual booking path even though modern checkout uses documented `{holdGroupId}`.

### 6.3 Detailed conflicts and uncertainties

1. **Access token persistence (resolved by API-008 in REVIEW):** Original audit found live code storing under `cinelux_token` in local/session storage; API-008 now keeps live access JWT/user in module memory only, purges legacy keys, isolates mock sessions under `cinelux_mock_session`, and refreshes through the HttpOnly cookie + CSRF. `rememberMe` is now only a non-sensitive UI preference in live mode; backend cookie lifetime governs persistence (clarified in API-010).
2. **Genre authorization anomaly:** Genre mutations list optional Bearer as temporary dev access with intended ADMIN-only. Do not implement admin UI as if optional is final. `GET /genres/{id}` documents no auth; `GET /genres` none.
3. **Suspicious payment route (resolved by runtime OpenAPI):** The runtime staging OpenAPI exposes `GET /payments/me/booking/{bookingId}` returning `PaymentResponse[]`; the documented `-seats` suffix was a typo. `paymentsApi.getPaymentsForBooking` was corrected to `/payments/me/booking/{bookingId}` (REVIEW).
4. **Response omissions:** 16 endpoints lack response body/example per prior comparison: register/logout/logout-all/verify-email/resend/forgot/reset, profile patch/change password, holds me/group, bookings me/detail, payment get/list, tickets by booking. UI adapters that guess array/envelope/message must be treated as PARTIAL/VERIFY.
5. **Messaging assumptions:** `toPasswordResetResult` and UI fallback messages handle undocumented bodies; mock token/TTL/single-use details are frontend-only, not backend guarantees. HTTP success for forgot is documented anti-enumeration; do not reveal account existence.
6. **ID and currency shapes:** Backend numeric IDs and UUID hold group vs mock labels/order codes. Currency displayed from backend `USD` when booking/payment exists; pre-booking mock totals may differ from server. Do not merge them as if authoritative.
7. **Lifecycle:** Backend booking statuses limited to PENDING_PAYMENT/CONFIRMED/CANCELLED/EXPIRED; UI legacy statuses CHECKED_IN/REFUNDED/HELD are derived/mock-only. Checked-in is ticket-level in backend; CANCELLED vs REFUNDED payment status must not be conflated. Payment terminal statuses include SUCCESS_LATE; late success handled in UI verification code but not end-to-end tested.
8. **Protected QR/ticket credential:** Backend ticket list schema does not include `ticketCode`; QR is protected PNG stream. Ticket check-in accepts `TKT-` code scanned from that QR. Live frontend must not fabricate a QR or display one for unpaid bookings. Scanner direct TKT path exists; ticket code should come from trusted server-issued QR.
9. **`unavailable-seats`:** Backend returns only IDs currently held or booked, does not say which; no full seat statuses/pricing. Runtime staging OpenAPI marks the endpoint with `bearerAuth` and an anonymous call returns `401`, so the live seat map requires an authenticated session to show availability; unavailable IDs are displayed as `SOLD` without inventing a held/sold split.
10. **Roles and endpoint availability:** Backend role table mentions STAFF view permissions but supplied endpoints do not provide staff-wide booking/ticket listing. UI exposes admin pages to scanner; backend remains authoritative. Some admin route statuses should be 403 for STAFF; if a route does not exist, that's not authorization proof.

## 7. Known Issues and Risk Register

| ID | Severity | Risk | Evidence / impact | Planned task |
| --- | --- | --- | --- | --- |
| R-01 | Critical | Access JWT persisted in Web Storage | Mitigated in API-008 (REVIEW): live access token/user are module-memory only; legacy `cinelux_token`/`refresh`/`user` keys are purged; mock sessions isolated under `cinelux_mock_session`. Awaiting user review/acceptance | API-008, API-010 |
| R-02 | Critical | Mock seat map silently used in REST mode | Mitigated in API-020 (REVIEW): live `getSeatMap` builds from runtime showtime + auditorium + seat-layout + unavailable-seats (no `/showtimes/{id}/seats`); staging empty so visual verification pending | API-020 |
| R-03 | Critical | Live catalog IDs do not match backend numeric IDs | Mitigated in API-018/019/020/021 (REVIEW): showtime/auditorium/seat IDs come from runtime numeric records; label selections resolve through `GET /auditoriums/{id}/seat-layout` to numeric IDs before `POST /seat-holds`; legacy showtime hold/release now throw unsupported | API-018, API-021 |
| R-04 | High | Payment attempt/idempotency key not durable | `handleStartPayment` generates new key per call; booking persisted only after payment returns; network uncertainty can lead to another attempt when retried | API-026 |
| R-05 | High | Automatic verification may retry state-changing POST uncontrollably | REST polling calls verify every 5s indefinitely while PENDING/local not expired; no backoff, bounds, visibility/abort or shared in-flight guard with manual click | API-028 |
| R-06 | High | Unpaid/pending booking can look paid and display local QR pass | MyTickets upcoming includes PENDING_PAYMENT; renders boarding pass; fallback `QRCodeSVG` with locally built payload; total labeled Paid | API-031, API-033 |
| R-07 | High | Protected QR failure has client-generated fallback when ticketCode present | BoardingPassCard renders QRCodeSVG(qrPayload) if qrImageUrl null; errors swallowed; loading fallback can remain indefinite | API-033 |
| R-08 | High | Legacy REST branches remain reachable with incompatible/undocumented requests | `createPosBooking` sends legacy payload to documented `POST /bookings`; refund/release/verify-qr/admin CRUD/auditorium/dashboard target undocumented paths; fake client PENDING/REFUNDED statuses could leak into live ledger. Showtime planner/seat-map/payments branches were moved to runtime routes in API-018–026; remaining legacy branches stay tracked | API-018, API-024, API-026, API-034, API-038 |
| R-09 | High | RBAC UI exposes admin controls to STAFF scanner role | App guard allows both roles for all management routes; backend permissions narrower | API-015 |
| R-10 | High | Logout revocation failure is silent and may leave valid refresh cookie | AuthContext clears before request; service catches failure; backend unreachable leaves HttpOnly cookie; reload behavior uncertain | API-012 |
| R-11 | Medium | CSRF cache/header lifecycle unreliable | Module-scope cache never rotates/invalidates; custom and Axios built-in XSRF handling coexist; error swallowed on CSRF GET in request interceptor; may fail refresh/logout after token rotation | API-009 |
| R-12 | Medium | Refresh/reload cannot work without stored JWT under required design | API-008 (REVIEW) now refreshes from an in-memory access token and syncs rotated tokens to AuthContext; live reload still starts anonymous because cookie-only session restore and clean no-cookie handling remain API-010 | API-008, API-010 |
| R-13 | Medium | Session/account changes leave stale query/UI state | Query provider cache never cleared on logout/account change; pages duplicate fetches with useEffect; no useQuery dedupe | API-010, API-015 |
| R-14 | Medium | Live booking/ticket metadata incomplete | `/bookings/me` response unspecified; live numeric showtime IDs cannot join mock movies; items/tickets errors swallowed; admin live `getBookings` raw data incompatible | API-024, API-025, API-031 |
| R-15 | Medium | Payment expiry/failure UX only partially authoritative | Local countdown may show expired while backend state pending/paid; no backend cancel for pending booking; QR display lacks qrString fallback; late success/ticket issuance timing unverified | API-027–API-030 |
| R-16 | Medium | Error handling loses status/context or suppresses failures | Service rewraps errors; admin `updateShowtime` ignores errors; item/ticket hydration catches to []; polling errors silent; protected QR errors silent | API-007, API-028, API-033 |
| R-17 | Medium | Documentation/runtime not verified; no automated tests/type system | Staging runtime OpenAPI captured in API-002 (58 paths/66 schemas) but some response bodies remain unspecified; anomalies remain with backend (API-003); no test runner or TypeScript; endpoint mapping verified by ad-hoc mocked harness only | API-002, API-003, API-035–API-038 |
| R-18 | Low | Unused duplicate QueryClient and stale legacy dates | `src/lib/queryClient.js` unused/counter-style retry config; fixtures dated 2026-12-05..11 versus current 2026-12-16; okay for demo but must not be perceived as live data | API-006, API-018, Phase 8 cleanup only if approved |

## 8. Planning Constraints Preserved

- React UI, Tailwind tokens, layouts and existing features remain unchanged until each task is approved.
- Mocks remain available as fallback/demo and for regression comparison; no fake data may silently mix with live responses.
- No invented endpoints, request bodies, response fields, status transitions, polling rules or backend guarantees.
- Access JWT must move to memory, refresh token remains HttpOnly cookie, credentialed requests and CSRF header per verified backend.
- Booking remains hold → create booking `{holdGroupId}` → KHQR create by `bookingId` → display PENDING → controlled verify → issued tickets/QR.
- Backend authorization and state transitions are authoritative; do not simulate payment success or treat frontend guards as security.
- One approved task at a time; each task ends with build/lint/type/test/manual evidence actually run, documentation update and stop.

## 9. Roadmap Overview

The original task IDs are preserved. Adjustments from inspection:

- **API-004** mapping/roadmap deliverables were requested as part of this API-001 assignment and are absorbed here, marked COMPLETED to avoid duplicate planning work.
- **API-002** confirmed staging runtime OpenAPI (58 paths / 66 schemas) and is REVIEW; **API-003** stays BLOCKED for backend-owned gaps (missing documented routes, staging fixture data, `/auditoriums/{missing}` 500).
- **API-005–007** already have partial code baseline and are REVIEW, not redone from scratch. Hardening defects are tracked in later tasks (especially API-008/009).
- **API-008 and API-018–021 endpoint adapters are implemented and in REVIEW**; staging currently has 0 showtimes/auditoriums so data-dependent UI verification awaits seeded fixtures.
- Catalog-dependent tasks are isolated/blocked where contracts remain unavailable; documented-contract payment/ticket tasks can proceed only when they can be verified with approved backend fixtures and without inventing missing APIs. If backend numeric showtime/seat test data is unavailable, those live integration steps must also be marked blocked rather than simulated.

| Phase | Tasks | Current status summary |
| --- | --- | --- |
| 1 Audit/planning | API-001–004 | 001/004 COMPLETED; 002 REVIEW; 003 BLOCKED on backend answers |
| 2 API infrastructure | API-005–008 | 005–007 REVIEW baseline; 008 REVIEW (implemented) |
| 3 Auth/user | API-009–015 | 011 REVIEW; others PENDING |
| 4 General data | API-016–018 | 016 PENDING; 017 BLOCKED; 018 REVIEW (contracts confirmed, adapters implemented) |
| 5 Seat/booking | API-019–025 | 019/020/021 REVIEW (implemented, live fixture pending); 022/025 PENDING; 023/024 REVIEW baseline |
| 6 Payment | API-026–030 | 026 IN PROGRESS (runtime payment method + path fixed; idempotency lifecycle pending); 027–030 PENDING |
| 7 Tickets/check-in | API-031–034 | 031/033 REVIEW baseline; 032/034 PENDING |
| 8 Final verification | API-035–039 | All PENDING (depend on prior phases/backend availability) |

## 10. Detailed Task Plan

Each task includes objective, scope, dependencies, likely files, implementation steps, acceptance criteria and testing instructions. Files are estimates pending inspection at task start. Executed/updated tasks: API-001/absorbed API-004 (COMPLETED), API-008 (REVIEW), API-002/018/019/020/021 (REVIEW), API-026 (IN PROGRESS); remaining tasks are pending/blocked as marked.

### API-001 — Inspect frontend architecture and existing API integration

- **Status:** COMPLETED
- **Objective:** Inventory stack, routing, state, mock services/data, features and contract gaps; produce planning documents without changing source.
- **Scope:** Read-only inspection; create `API_INTEGRATION_PROGRESS.md` and `API_INTEGRATION_MAPPING.md`; lint baseline; OpenAPI availability probe.
- **Dependencies:** None.
- **Files likely modified:** `API_INTEGRATION_PROGRESS.md`, `API_INTEGRATION_MAPPING.md` only.
- **Implementation steps:** Enumerate source/docs; inspect App/routes/auth/client/service/pages/mocks; summarize JSON fixtures; read backend doc and prior comparison; probe OpenAPI; lint; record findings/risks/roadmap.
- **Acceptance criteria:** Both docs exist, evidence-based, distinguish existing mock/partial code from completed integration; no app source/package/mock changes.
- **Testing instructions:** `npm run lint`; `git status --short`; confirm only two new planning files changed. Runtime backend not required for this audit.

### API-002 — Confirm frontend/backend contract against runtime OpenAPI

- **Status:** REVIEW — staging runtime OpenAPI fetched and compared 2026-12-17; see implementation notes.
- **Implementation notes (2026-12-17):** Staging `/v3/api-docs` (reached through the configured dev proxy target without printing it) returned 58 paths / 66 schemas; local runtime earlier returned 57 paths / 64 schemas and staging only adds `/api/v1/images` (+ `ImagePageResponse`, `ImageUploadResponse`). Runtime confirms `GET/POST /showtimes`, `GET/PUT/DELETE /showtimes/{id}`, `PATCH /showtimes/{id}/status`, `GET /schedule` (`from` required, `to` optional), `GET /auditoriums`, `GET /auditoriums/{id}`, `GET /auditoriums/{auditoriumId}/seat-layout`, `GET /seat-holds/showtimes/{showtimeId}/unavailable-seats`, `GET /seat-holds/me|group/{id}`, `POST/DELETE /seat-holds`, `POST /payments`, `GET /payments/me/{id}`, `POST /payments/me/{id}/verify`, `GET /payments/me/booking/{bookingId}`, `POST /bookings`, `GET /bookings/me`, `GET /bookings/me/{bookingId}`, `GET /booking-items/booking/{bookingId}`, `GET /movies/{movieId}/showtimes`. Runtime does **not** expose documented `/admin/showtimes*`, `/showtimes/{showtimeId}/seats`, `/showtimes/{showtimeId}/hold` or `/release`. Request schemas confirmed: `ShowtimeRequest {movieId, auditoriumId, startsAt, endsAt?, basePrice}`, `ShowtimeStatusRequest {status}`, `CreatePaymentRequest {bookingId, paymentMethod, idempotencyKey}`, `HoldSeatsRequest {showtimeId, seatIds:Long[]}`. Staging public `GET /showtimes` and `/auditoriums` return `200 []`; `/schedule` returns a valid empty day; protected routes return 401 without Bearer. `/bookings/me` behaviour with a valid staging token remains unverified.
- **Objective:** Replace documentation-only assumptions with verified runtime route/schema facts.
- **Scope:** Read/save `/v3/api-docs` (or Swagger/controller evidence), compare all 36 documented routes and prior 23 legacy REST calls; no code changes.
- **Dependencies:** API-001; backend running/reachable; authorization to inspect schema.
- **Files likely modified:** `docs/api/API_SPEC_COMPARISON.md`, `API_INTEGRATION_MAPPING.md`, possibly `docs/api/README.md`.
- **Implementation steps:** Fetch OpenAPI JSON; list method+path+schema; diff docs; record missing response bodies, auth annotations, `-seats` and genre anomaly; mark runtime-verified rows.
- **Acceptance criteria:** Every planned live route classified documented/undocumented; exact schemas/status codes captured; no guessed contracts.
- **Testing instructions:** `curl -s http://localhost:8080/v3/api-docs` piped to JSON validation, or Swagger UI inspection; compare endpoint count and schemas.

### API-003 — Resolve backend gaps/anomalies with backend developer

- **Status:** BLOCKED — requires OpenAPI/backend owner decisions.
- **Runtime observations to report (2026-12-17):** staging `GET /auditoriums/{missing}` returns `500` instead of `404`; staging has 0 showtimes and 0 auditoriums (no fixtures for live verification); documented `/admin/showtimes*`, `/showtimes/{id}/seats`, `/showtimes/{id}/hold|release` are absent from the staging runtime OpenAPI; local runtime `GET /bookings/me` returned `500` while `GET /bookings/me/{bookingId}` worked; local `POST /payments` with `KHQR` returned `503 Bakong Account ID is invalid` (backend config) while `BAKONG_KHQR` returned `400`.
- **Objective:** Obtain authoritative answers for missing catalog/showtime/layout routes, suspicious payment path, optional genre auth, missing staff-wide reads, undefined response bodies, refund scope.
- **Scope:** Backend coordination/documentation; no frontend feature implementation.
- **Dependencies:** API-002; backend developer/product decisions.
- **Files likely modified:** `API_INTEGRATION_MAPPING.md`, `API_INTEGRATION_PROGRESS.md`, `docs/api/` reference notes.
- **Implementation steps:** Send gap register G-01–G-07; obtain routes/DTO/auth/status decisions; map each to task impact and unblock criteria.
- **Acceptance criteria:** Each gap is resolved with written contract or explicitly deferred; affected tasks updated BLOCKED/PENDING accurately.
- **Testing instructions:** Re-fetch OpenAPI/contract after backend fix; verify genre admin enforcement and payment route with authenticated/unauthenticated probes where safe.

### API-004 — Integration mapping and prioritized roadmap

- **Status:** COMPLETED — scope absorbed into API-001 per assignment.
- **Objective:** Map every frontend feature to API status and propose dependency-ordered roadmap.
- **Scope:** Planning docs only.
- **Dependencies:** API-001.
- **Files likely modified:** `API_INTEGRATION_MAPPING.md`, `API_INTEGRATION_PROGRESS.md`.
- **Implementation steps:** Group features; assign allowed statuses; record anomalies/risks; preserve task IDs; define acceptance criteria/tests; choose first implementation recommendation.
- **Acceptance criteria:** Mapping uses required columns/statuses; all 39 task IDs accounted for with required fields.
- **Testing instructions:** Manual review of tables against source references and planned status counts.

### API-005 — Configure environment variables/API base URL (baseline review)

- **Status:** REVIEW — existing code present; not runtime-verified in API-001.
- **Objective:** Confirm local-first proxy, production config and safe env documentation.
- **Scope:** Env/base URL config only; no auth-storage or feature changes.
- **Dependencies:** API-004.
- **Files likely modified:** `.env.example`, `src/services/apiClient.js`, `vite.config.js` only if validation finds defect.
- **Implementation steps:** Confirm all env reads; verify dev local URL uses proxy and remote URL verbatim; verify production requires explicit API URL; confirm no secret uses `VITE_`; document mode switch.
- **Acceptance criteria:** Dev credentialed requests same-origin via `/api/v1`; production/staging base URL configurable; `.env.example` placeholders accurate; no `.env` reads/commits.
- **Testing instructions:** Start approved dev frontend + backend; inspect browser request URL/proxy; build with explicit `VITE_API_BASE_URL` in a non-source-output target or verify resolved config without committing artifacts; check network cookie origin.

### API-006 — Establish/improve HTTP client and query usage (baseline review)

- **Status:** REVIEW — Axios client and QueryClient exist; pages bypass query layer.
- **Objective:** Harden reusable HTTP client behavior and remove abandoned duplicate client configuration where approved.
- **Scope:** `apiClient` public interface, timeouts, cancellation support, header default correctness; pick single QueryClient. No token-policy rewrite here if that would duplicate API-008; coordinate shared edits.
- **Dependencies:** API-005.
- **Files likely modified:** `src/services/apiClient.js`, `src/services/queryClient.js`, possibly remove unused `src/lib/queryClient.js`, `src/main.jsx`; pages only in later feature tasks.
- **Implementation steps:** Decide one XSRF mechanism with API-009; ensure `Content-Type` not forced for blob GET if unnecessary; expose safe abort support; confirm retry config uses normalized errors; avoid behavior changes to callers in same step unless scoped.
- **Acceptance criteria:** Single QueryClient source; Axios instance exports default + error/refresh helpers compatible with service; 4xx/5xx/mutation retry policy explicitly defined; no duplicate auth interceptor risk.
- **Testing instructions:** `npm run lint`; focused manual requests GET JSON and GET PNG; check mutation retry never auto-repeats beyond approved auth replay; verify no duplicate provider config.

### API-007 — Centralized API error handling (baseline review + hardening)

- **Status:** REVIEW — `normalizeApiError` exists; callers/UI still lose or suppress context.
- **Objective:** Consistent typed error contract across auth/service/UI without losing backend status/message/Retry-After.
- **Scope:** Error normalization, service wrapping, representative UI error states; no redesign of pages.
- **Dependencies:** API-005, API-006.
- **Files likely modified:** `src/services/apiClient.js`, `src/services/cinemaService.js` (error wrappers), `src/services/queryClient.js`, affected pages/components error displays.
- **Implementation steps:** Define fields preserved (status, code/message if available, data, retryAfter, isApiError, cause); use consistently for auth and feature calls; distinguish 400/401/403/404/409/429/5xx/network; ensure refresh failure reports actionable message and no sensitive internals; stop swallowing meaningful failures (coordinate hydration tasks).
- **Acceptance criteria:** UI can display backend message safely; status available for retry/UX decisions; mutations never auto-retried on 5xx/429; 401 refresh notifications still work.
- **Testing instructions:** Approved backend/curl or mock Axios adapter probes for 400/401/403/404/409/429/500/network/timeout; manual check login invalid, expired session, hold conflict, protected QR error; `npm run lint`.

### API-008 — Live auth transport and token lifecycle hardening

- **Status:** REVIEW (implemented 2026-12-17; awaiting user review/test; Sheet + local mirror updated).
- **Objective:** Align live session transport with backend: access JWT in memory only, refresh token only in HttpOnly cookie, credentialed refresh/replay and session-event synchronization.
- **Scope:** Live-mode token store, request/reply interceptors and AuthContext token synchronization. Replace Web Storage JWT use for real sessions. Do not add feature endpoints. Mock demo behavior can remain isolated only if it cannot write real-looking tokens into shared live transport; no real refresh token ever in JS.
- **Dependencies:** API-005–007 baseline; coordinate CSRF helper with API-009; session bootstrap UI acceptance completed with API-010.
- **Files likely modified:** `src/services/authStorage.js` (or replacement in-memory token module), `src/services/apiClient.js`, `src/context/AuthContext.jsx`, `src/services/cinemaService.js` (auth mappings).
- **Implementation steps:** (1) Introduce module-scoped access token get/set/clear, not persisted; keep only non-sensitive UI preference `rememberMe` if desired. (2) Request interceptor reads memory; `loginWithBackend` stores returned token in memory through auth flow; never write `cinelux_token`/refresh token to storage. (3) Refresh only via cookie+CSRF; single-flight; update memory and notify state with new token or expose getter used by context; replay original non-auth request once. (4) On refresh failure clear memory, cancel/deny replay, emit expired once; do not notify expired on successful refresh; remove legacy persisted keys during migration. (5) Confirm `withCredentials` on all cookie-bearing calls including refresh/logout; no Authorization required on login/register/CSRF if token absent.
- **Acceptance criteria:** After live login/refresh, localStorage/sessionStorage contain no access token, no real refresh token, no auth header persisted; Authorization Bearer comes from memory; parallel 401s cause exactly one refresh POST and each original request replays at most once; failed refresh clears memory and triggers sign-in state; auth endpoints never enter refresh loop; mock mode still functions.
- **Testing instructions:** Unit-style test or manual with approved backend: login, inspect DevTools Application storage and network headers/cookies; tamper/expire access token and fire parallel protected GETs; confirm one refresh and replay; invalidate refresh cookie and confirm clean logout; reload behavior handed to API-010; `npm run lint` and approved build. Do not use real payment or store tokens in test artifacts/logs.
- **Implementation notes (2026-12-17):** `authStorage.js` now keeps the live access token and user only in module memory, purges legacy `cinelux_token`/`cinelux_refresh_token`/`cinelux_user` keys, and isolates mock demo sessions under `cinelux_mock_session` (with legacy mock migration). `apiClient.js` reads memory for Bearer (skipping auth endpoints that do not need it), fetches CSRF + refresh with `withCredentials`, rotates memory on success and emits one `refreshed` event, and on failure clears memory and emits one `expired` event from the shared single-flight promise. `authApi.loginWithBackend` places the access token in memory and never reads a refresh token from the body; `AuthContext` syncs refreshed/expired events and memory user. Verified with Node/Vite harnesses (memory-only storage, one refresh for parallel 401s, one replay max, failed refresh clears + emits expired once, auth endpoint 401 does not refresh, mock login/logout/migration still work) and live local backend (login, Bearer `/users/me`, tampered-token parallel refresh through `/auth/csrf` + `/auth/refresh`, logout 204 with cookie cleared). `npm run lint` (0 errors, 1 pre-existing warning) and `npm run build:http` pass.
- **Residual / handoff:** Page reload with a valid refresh cookie intentionally remains anonymous until API-010 implements cookie-only restore. `apiClient` still uses the existing cached CSRF helper; single-flight CSRF bootstrap and cache invalidation after rotation/logout/session boundaries belong to API-009. `rememberMe` persists only the non-sensitive UI preference (`cinelux_remember`) in live mode; HttpOnly cookie lifetime is backend-controlled, clarified in API-010.

### API-009 — CSRF bootstrap and cookie lifecycle

- **Status:** REVIEW (implemented 2026-12-23; lint, build and single-flight check passed; not live-verified; Sheet sync pending)
- **Objective:** Reliable CSRF token acquisition/attachment for documented protected auth mutations and refresh/logout.
- **Scope:** CSRF helper/interceptor only; no role/feature changes.
- **Dependencies:** API-008 shared transport (coordinate/sequence to avoid conflicting changes); API-006/007.
- **Files likely modified:** `src/services/apiClient.js`, possibly extracted CSRF utility/tests.
- **Implementation steps:** Use credentialed `GET /auth/csrf`; consume server `headerName` (expected `X-XSRF-TOKEN`) and masked token; single-flight concurrent bootstrap; define precise protected routes (refresh, logout, logout-all, verify/resend email, forgot, reset as documented); do not attach to login/register (CSRF-exempt) or Bearer-only user endpoints unless verified; invalidate/re-bootstrap on session boundaries/token rotation; choose one XSRF mechanism; handle bootstrap failure explicitly without uncontrolled mutation retry; never read/document HttpOnly refresh cookie.
- **Acceptance criteria:** Protected auth mutations carry matching header/cookie and succeed live; login/register work without CSRF; stale cached token not reused after rotation/logout; parallel calls share bootstrap; bootstrap failure surfaces controlled error; no CSRF token persisted in storage.
- **Testing instructions:** Approved backend with cookie jar/browser: inspect `/auth/csrf` then forgot/reset/logout/refresh headers; repeat after rotation; concurrent refresh/logout smoke; negative test missing/wrong token yields normalized 403; `npm run lint`.

### API-010 — Login and session restoration

- **Status:** REVIEW (implemented 2026-12-23; lint and build passed; not live-verified; Sheet sync pending)
- **Objective:** Make login and page reload restore a valid session from HttpOnly refresh cookie without persisted JWT.
- **Scope:** AuthProvider initialization sequence, login flow, fetchMe hydration, expiry cleanup. No social login/new UI design.
- **Dependencies:** API-008, API-009, API-011 baseline; API-007.
- **Files likely modified:** `src/context/AuthContext.jsx`, `src/services/authStorage.js`/memory module, `src/services/apiClient.js`, `src/services/cinemaService.js`, `src/main.jsx` possibly query cache clear, `LoginPage` only if status/redirect needs adjustment.
- **Implementation steps:** On bootstrap attempt credentialed refresh using cookie+CSRF once (no requirement for stored JWT), then `GET /users/me` with in-memory access token; expose restoring state to avoid flash/duplicate redirects; on no valid cookie mark anonymous without noisy error; on login store token only memory + user state, discard any stale storage keys; refresh updates context; expired clears auth and user-specific caches. Clarify `rememberMe`: cannot set HttpOnly cookie properties from JS; rely on backend cookie lifetime, remove misleading persistence promise if not supported.
- **Acceptance criteria:** Reload with valid refresh cookie restores user/role without token in Web Storage; reload without cookie shows unauthenticated cleanly; expired/invalid cookie clears session/cache; login/logout transitions deterministic; no stale previous-account UI.
- **Testing instructions:** Live approved backend: login, reload, navigate protected pages, clear/expire cookie, reload; inspect network `/auth/refresh` optional only when necessary + `/users/me`; verify storage empty of tokens; mock mode login still works; `npm run lint`.

### API-011 — Registration (baseline review)

- **Status:** REVIEW — aligned code path exists, not live-verified here.
- **Objective:** Confirm customer self-registration performs `POST /auth/register` with `{name,email,password}` then behaves per verified backend response (current design auto-login).
- **Scope:** Registration request/response handling and UX error/loading states on existing LoginPage tabs; no role self-selection.
- **Dependencies:** API-002 (response confirmation), API-007, API-008/010 for resulting session.
- **Files likely modified:** `src/services/cinemaService.js`, `src/context/AuthContext.jsx`, `src/pages/auth/LoginPage.jsx` only if needed.
- **Implementation steps:** Confirm response schema/status; keep public role CUSTOMER server-assigned; map duplicate 409 message; after success auto-login using documented endpoint if account immediately usable; if backend requires verification, surface message instead of assuming session; do not send `phone`/role on wire if unsupported.
- **Acceptance criteria:** Valid signup returns 201 and yields session only when backend permits; duplicate/invalid input displays safe backend error; payload only documented fields; no elevated role sent.
- **Testing instructions:** Live test unique test email then duplicate email, wrong validation; inspect request body/response status; confirm storage rules from API-008; mock registration regression.

### API-012 — Logout and logout-all

- **Status:** IN PROGRESS (2026-12-23: current-device logout hardened; logout-all UI and failure message need approval; Sheet sync pending)
- **Objective:** Revoke server session(s) reliably and clear local/cache state with honest degraded behavior.
- **Scope:** Current-device logout and all-devices service/UI action if approved; preserve page design, may add control in existing navigation/menu only if explicitly approved.
- **Dependencies:** API-008/009/010.
- **Files likely modified:** `src/context/AuthContext.jsx`, `src/services/cinemaService.js`, `src/services/apiClient.js`, existing profile/logout controls in `AdminTopbar`/`CustomerNavbar` or new minimal action if approved.
- **Implementation steps:** Send logout while credentials/memory token still available for logout-all; do not clear before request; on success clear memory/user/cache; on failure decide explicit user-visible degraded signed-out state and prevent silent cookie re-login; logout-all sends Bearer+cookie+CSRF then clears; remove CSRF token cache on logout; invalidate query cache.
- **Acceptance criteria:** Successful logout revokes refresh cookie server-side and clears UI; logout-all invalidates other sessions; offline logout is not misleading; no token in storage; logout controls work by role.
- **Testing instructions:** Live backend: login two sessions, logout one verify refresh fails for it; logout-all verify other refresh fails; inspect status 204/200; stop backend/network failure test; `npm run lint`.

### API-013 — Email verification and password recovery

- **Status:** PENDING — forgot/reset partially implemented; verification UI absent.
- **Objective:** Complete documented verification/reset flows with CSRF handling and anti-enumeration.
- **Scope:** Harden existing Forgot/Reset pages; add verification/resend UI/routes only if in approved design (no redesign). Service methods exist.
- **Dependencies:** API-007, API-009; API-002 for unspecified responses.
- **Files likely modified:** `cinemaService.js`, `ForgotPasswordPage.jsx`, `ResetPasswordPage.jsx`, optionally new auth page/routes/App.jsx if verification UI approved.
- **Implementation steps:** Keep register/login CSRF-exempt; forgot sends `{email}` CSRF and generic success; reset sends only `{token,newPassword}`, validates confirm locally, handles invalid/expired token; verify-email token route consumes token per backend; resend sends normalized email and generic messaging; no mock `demoResetToken` in live; handle missing token/invalid query safely.
- **Acceptance criteria:** Forgot never reveals account existence; reset works with valid token and rejects invalid/reuse; verify/resend wired if UI approved; all protected mutations use verified CSRF; no mock reset token exposed live.
- **Testing instructions:** Live: forgot unknown/known both generic; reset bad token displays backend message; valid test-account token flow approved by backend; CSRF missing negative check; mock forgot→reset regression remains.

### API-014 — User profile and password management

- **Status:** PENDING — service methods only, no screens.
- **Objective:** Connect profile update/password change when product approves UI surfaces.
- **Scope:** Existing settings/profile placement only; no new design unless requested; typed response handling after backend schema confirmation.
- **Dependencies:** API-002 (response bodies), API-008/010, API-007.
- **Files likely modified:** `src/services/cinemaService.js`, `src/context/AuthContext.jsx` if profile update reflects state, `Placeholder`/existing settings page only with approved UI scope.
- **Implementation steps:** Confirm PATCH responses; update `name` only; map returned/updated user into AuthContext; change password sends current/new, handles errors, doesn't echo values; ensure UI loading/error/success.
- **Acceptance criteria:** Authorized user updates own name and password successfully; invalid current password shows backend error; no role/email fields sent unless documented; no password logged/stored.
- **Testing instructions:** Live approved test user: patch name then fetch `/users/me`; wrong current password then correct change and re-login; verify 401/expired behavior; `npm run lint`.

### API-015 — Role-based access control and protected routes

- **Status:** PENDING.
- **Objective:** Align UI capabilities/routes with documented backend roles without treating UI as security.
- **Scope:** Role-to-capability map, route guards, nav visibility, authenticated redirects, cache isolation. No new role system.
- **Dependencies:** API-008/010; API-002/003 for STAFF read capabilities; backend authorization remains authoritative.
- **Files likely modified:** `src/context/AuthContext.jsx`/`useAuth.js`, `src/components/common/ProtectedRoute.jsx`, `src/App.jsx`, `src/layouts/AdminLayout.jsx`, `src/components/admin/AdminSidebar.jsx`, `adminNav.js`, `LoginPage.jsx`, affected admin pages for read-only vs mutating controls.
- **Implementation steps:** Define explicit capability sets from verified backend docs; map ADMIN all documented admin capabilities, STAFF only check-in/ticket read (plus verified view lists), CUSTOMER catalog/hold/own booking; protect management routes for admin only or render read-only verified pages for STAFF; scanner route dedicated or guarded action; redirect authenticated users appropriately after login and preserve intended route; clear TanStack cache on identity change; surface backend 403 distinctly.
- **Acceptance criteria:** CUSTOMER/STAFF direct URL cannot open disallowed UI management pages; STAFF can still reach documented check-in surface; ADMIN retains management access; backend 403/401 handled; UI hiding never claimed as security; no unauthorized data cached across account switch.
- **Testing instructions:** With each seeded/live role, navigate direct routes and inspect visibility/actions; curl same endpoints with each role token/cookie confirm backend rejects; logout/login as another user confirm no stale data; `npm run lint`.

### API-016 — Genre listing and details

- **Status:** PENDING — backend ready in supplied docs; no genre service/UI yet.
- **Objective:** Retrieve public genres and details using documented numeric IDs.
- **Scope:** Add reusable genre service methods and, if approved, wire read-only display/filter options without inventing movie-genre linkage. Do not implement mutations here.
- **Dependencies:** API-006/007; runtime confirmation API-002; movie linkage remains blocked by API-018.
- **Files likely modified:** `src/services/cinemaService.js` or new `src/services/genreService.js`, potentially catalog/admin genre display components later.
- **Implementation steps:** Implement `GET /genres` and `GET /genres/{id}` with numeric validation; normalize empty list; map backend `{id,name,description}` without replacing movie string genres silently; only display genre metadata where it can be labeled as backend data.
- **Acceptance criteria:** Empty list and populated list handled; detail 404 normalized; no 5xx auto-retry storm; no invented association between backend genre IDs and mock movies.
- **Testing instructions:** Approved backend or contract fixture: GET genres empty/populated, GET missing ID 404, mock regression; `npm run lint`; focused UI test only if wired.

### API-017 — Genre administration

- **Status:** BLOCKED — backend authorization anomaly; intended ADMIN-only.
- **Objective:** Admin CRUD UI/service only after backend enforces and documents ADMIN-only authorization.
- **Scope:** Genre administration if approved after G-02 fix; no movie edit changes until movie API exists.
- **Dependencies:** API-003/G-02 backend fix; API-002; API-015; API-016.
- **Files likely modified:** genre service, existing admin management UI/new genre section only if approved, `App.jsx`/nav if route added.
- **Implementation steps:** Verify OpenAPI/backend enforcement rejects unauthenticated/CUSTOMER/STAFF; implement POST/PUT/DELETE with full name/description semantics; confirm 409 duplicate/validation messages; update list only after server success.
- **Acceptance criteria:** Only ADMIN succeeds; others 401/403 displayed; duplicate/blank/overlength handled; description not accidentally cleared on update; no temporary optional-auth dependency.
- **Testing instructions:** After backend fix: curl/browser each role for POST/PUT/DELETE; duplicate case/409; empty fields/400; `npm run build`/lint if UI changed.

### API-018 — Resolve missing movie/cinema/theater/showtime/seat-layout APIs

- **Status:** REVIEW — runtime contracts confirmed; frontend adapters implemented; staging fixtures pending.
- **Implementation notes (2026-12-17):** `showtimesApi.js` now derives admin day/week planner responses from public `GET /showtimes` + `GET /auditoriums` + `GET /schedule` instead of runtime-missing `/admin/showtimes*`; session ids/hall ids are normalized to strings for UI lookups, metrics are `availabilityUnknown: true` / `null` rather than fake zeros. `createShowtime` posts runtime `ShowtimeRequest` (`startsAt` built as cinema-local `YYYY-MM-DDTHH:mm:00+07:00`); `updateShowtime` reads `GET /showtimes/{id}`, merges patch over the server record for full `PUT /showtimes/{id}`, and sends `PATCH /showtimes/{id}/status` only when status changes with runtime enum values; `deleteShowtime` calls `DELETE /showtimes/{id}`. `getShowtimes`/`getMovieShowtimes` use public `/showtimes` + `/auditoriums` + `/schedule`, mapping times in `Asia/Phnom_Penh`. `getSeatMap` builds a live `SeatMapView` from showtime + auditorium + seat-layout + unavailable-seat IDs (see API-020). Verified with a 25-case mocked Node harness through Vite `ssrLoadModule` (all pass) and staging OpenAPI path comparison. Live UI verification awaits seeded staging data.
- **Objective:** Obtain authoritative contracts and backend numeric IDs needed for all catalog-dependent customer/admin features.
- **Scope:** Contract resolution/design with backend; no frontend invention. Potential adapter specification once endpoints exist.
- **Dependencies:** API-002/003; backend developer must publish routes/schemas or explicitly defer features.
- **Files likely modified:** planning/mapping docs first; later service modules and mocks only after contract approval.
- **Implementation steps:** Obtain endpoints for movies catalog/detail/status/formats/genres/duration/media metadata; cinemas/theaters/halls/auditoriums with screen identity; showtimes list/detail by movie/date/hall with numeric ID, times, prices/currency, availability/status; full seat layout for showtime/hall mapping with numeric seat IDs, row/column, tier/price, accessible/status; decide pagination/filter shapes. Confirm date/time zones and what data is public vs staff/admin.
- **Acceptance criteria:** Written OpenAPI-backed contract for each missing entity with examples/auth; mapping from UI fields to real fields; clear list of deferred fields so no fake values shown live; numeric IDs usable in holds.
- **Testing instructions:** Fetch OpenAPI and compare documented schemas; call listing/detail endpoints with backend fixture; confirm returned numeric showtime/seat IDs accepted by `/seat-holds` in safe test environment.

### API-019 — Retrieve unavailable seats for showtime

- **Status:** REVIEW — wired as authoritative overlay in live `getSeatMap`; staging fixture verification pending.
- **Implementation notes (2026-12-17):** `seatsApi.getUnavailableSeats(showtimeId)` calls `GET /seat-holds/showtimes/{showtimeId}/unavailable-seats` and normalizes the `Long[]` response to numeric IDs. `getSeatMap` loads it in parallel with the layout/auditorium and marks only matching layout seat IDs as `SOLD` (the runtime response does not distinguish active holds from booked seats). 401/403 is converted to a clear sign-in message instead of showing fake availability; other errors propagate. Staging OpenAPI and anon probe confirm the endpoint requires Bearer. Empty staging data means a held seat has not yet been observed live.
- **Objective:** Fetch numeric seat IDs currently held/booked for a showtime through documented endpoint.
- **Scope:** Service/hook normalization and use as authoritative unavailability overlay; no invented sold/held distinction beyond backend data.
- **Dependencies:** API-006/007; API-002 runtime check of auth/path; real numeric showtime/seat IDs from API-018 before UI use.
- **Files likely modified:** `src/services/cinemaService.js`, later seat selection data hook/page when API-020 approved.
- **Implementation steps:** Validate numeric showtime ID; GET `/seat-holds/showtimes/{showtimeId}/unavailable-seats`; normalize Long[] to numeric ID set; handle empty/401/404/error; refresh on seat page load/refocus as appropriate without abusive polling; avoid marking unknown status as Sold in UI.
- **Acceptance criteria:** Correct numeric unavailable IDs returned for fixture showtime; IDs overlay corresponding real seat layout; errors don't degrade to fake available map; no nonnumeric IDs sent.
- **Testing instructions:** With backend fixture holding/booked seat: compare returned IDs via curl/service call; empty showtime returns []; expired hold no longer listed when backend expires; `npm run lint`/tests if added.

### API-020 — Integrate seat selection with backend availability

- **Status:** REVIEW — live seat map rebuilt from runtime routes; staging UI verification pending seeded fixtures.
- **Implementation notes (2026-12-17):** `seatsApi.getSeatMap` no longer calls the runtime-missing `GET /showtimes/{id}/seats`. It loads `GET /showtimes/{id}`, `GET /auditoriums/{auditoriumId}` (optional fallback if unavailable), `GET /auditoriums/{auditoriumId}/seat-layout`, and unavailable seat IDs; maps layout rows into `matrix`/`seats` with `id` label, row, column, tier, price, accessible and availability status (`SOLD` for unavailable, otherwise `AVAILABLE`). Tier keys come from `auditorium.pricingTiers`; because the runtime has no per-showtime per-seat pricing, every seat is priced at the showtime `basePrice` and tier prices are not invented. `holdDurationSeconds` is 300 per documented contract. `SeatSelectionPage` already calls `cinemaService.getSeatMap` in live mode; mock mode remains via `cinemaService`. Mock harness verified seat mapping, ADA override, unavailable overlay, and 401 message; staging has no auditoriums/showtimes to test visually.
- **Objective:** Render real live seat matrix with authoritative layout, price and availability; keep mocks isolated for mock mode.
- **Scope:** SeatSelectionPage/data orchestration, seat status mapping, conflict refresh; design preserved. No holds/payment beyond existing hold call.
- **Dependencies:** API-018 real layout/price API; API-019; API-007.
- **Files likely modified:** `src/services/cinemaService.js`, `src/pages/customer/SeatSelectionPage.jsx`, possibly `src/components/seats/SeatGrid.jsx`/seat state utilities if mapping needs adjustment.
- **Implementation steps:** In live mode require backend layout + unavailable IDs; map numeric IDs to grid seats; display server prices/currency/tiers; remove/hide mock fallback live; on load/retry/refocus refresh availability; if conflict response from hold refresh map and clear unavailable selection; display unknown/unavailable status honestly if backend lacks Sold/Held distinction.
- **Acceptance criteria:** Live page never displays generated mock seats/prices; unavailable seats cannot be selected; selected IDs are numeric backend IDs; expired holds become available after refresh; empty/error/loading states preserved.
- **Testing instructions:** With backend layout fixture, select available seat and confirm payload in API-021; have another session hold seat then refresh verify disabled; test sold/booked visually based actual status; mock mode still renders seeded demo; `npm run lint`, build.

### API-021 — Create seat holds

- **Status:** REVIEW — numeric seat-ID resolution and `POST /seat-holds` wired; live fixture verification pending.
- **Implementation notes (2026-12-17):** `holdSeats` resolves label seats case-insensitively through `GET /auditoriums/{auditoriumId}/seat-layout` (map label → numeric seat ID) and posts `{showtimeId:Long, seatIds:Long[]}` to `POST /seat-holds`; numeric inputs pass through. `resolveNumericSeatIds` no longer calls the runtime-missing `/showtimes/{id}/seats` map. Legacy `holdShowtimeSeats`/`releaseShowtimeSeats` (runtime-missing `/showtimes/{id}/hold|release`) now throw `unsupportedLiveApi` instead of issuing dead requests; live callers use `holdSeats` and `releaseHoldGroup`. Mock harness verified label resolution (`A1 → 101`), numeric passthrough and request body. Staging empty so concurrent hold/conflict has not been exercised live.
- **Objective:** Create backend hold group for selected real numeric seats and carry its UUID/expiry to checkout.
- **Scope:** Existing `POST /seat-holds` flow, response validation, conflict handling; no payment yet.
- **Dependencies:** API-018, API-019, API-020; API-007/008.
- **Files likely modified:** `src/services/cinemaService.js`, `SeatSelectionPage.jsx`, maybe checkout handoff types/helpers.
- **Implementation steps:** Send `{showtimeId: Long, seatIds: Long[]}` from backend entities; validate array response shares one holdGroupId/UUID/expiry; derive countdown from server `expiresAt`, not hard-coded 300 fallback; if partial response/array empty treat error explicitly; display backend conflicts 409 and refresh map; do not proceed with mock hold when live.
- **Acceptance criteria:** Request schema exact; 201 group persisted in navigation storage and checkout; conflict leaves user on seat page with refreshed availability; no mock-shaped `holdCode` in live path; expiry is server time.
- **Testing instructions:** Live approved backend fixture: capture POST/response; concurrent two-session attempt same seat confirm one 201 one conflict; inspect checkout `holdGroupId`/`expiresAt`; mock regression; `npm run lint`.

### API-022 — Handle seat-hold expiration and release

- **Status:** REVIEW — hold release on back/expiry hardened (2026-12-17); awaiting user review and live staging fixtures.
- **Implementation notes (2026-12-17):** `SeatSelectionPage.jsx` refreshes the seat map and clears newly-unavailable seats on hold conflict. `CheckoutPage.jsx` releases the hold group at most once on expiry or "Back to Seat Selection" when no booking exists yet, and never releases an already-created booking's hold group.
- **Objective:** Release holds correctly on user cancellation/expiry transition and trust server expiry.
- **Scope:** Client countdown/handoff/release calls; no invented extension/renew endpoint.
- **Dependencies:** API-021; API-009/010 maybe auth refresh; API-002 response confirmation.
- **Files likely modified:** `CheckoutPage.jsx`, `SeatSelectionPage.jsx`, `src/services/cinemaService.js`, booking expiry helper.
- **Implementation steps:** Use server `expiresAt`; check server time offset only if needed; stop actions when expired locally and revalidate if backend says still active; DELETE group UUID on back/cancel while still ACTIVE/unbooked only; don't release BOOKED group as if still hold; handle 204/404 already released; do not mark paid; no background tight polling; browser-close relies on backend TTL; refresh availability on return.
- **Acceptance criteria:** At most one release request per action/group; expired/used group release doesn't corrupt booking; correct redirect/back behavior; countdown reflects server timestamp; failures visible/recoverable where actionable.
- **Testing instructions:** Live short-TTL fixture or wait TTL: release on back returns 204 and seat available; let hold expire confirm server unavailability clears; release already released handles 404/idempotently; mock regression.

### API-023 — Create bookings (baseline review/hardening)

- **Status:** REVIEW — `{holdGroupId}` contract confirmed in staging OpenAPI; end-to-end still awaits seeded staging fixtures.
- **Objective:** Create `PENDING_PAYMENT` booking from active hold and use server deadline/amount/currency.
- **Scope:** Booking creation and returned DTO validation; no ticket issuance assumption.
- **Dependencies:** API-021/022; API-026 attempt persistence coordination; API-007.
- **Files likely modified:** `CheckoutPage.jsx`, `src/services/cinemaService.js` booking view builder.
- **Implementation steps:** Call once for current hold/attempt; validate response id/bookingCode/status PENDING_PAYMENT/paymentDeadline/total/currency; persist returned booking with attempt state before payment request; handle expired hold conflict (backend message) without retry loop; don't call when already booked for same hold; no legacy payload.
- **Acceptance criteria:** Server 201 booking matches active hold; UI shows server total/currency/deadline/status PENDING_PAYMENT; repeated accidental clicks do not create duplicate booking; errors normalized; mock parity.
- **Testing instructions:** Live numeric fixture: create hold then booking, inspect payload/response and storage; double-click test; expired/released hold negative; mock flow regression; `npm run lint`.

### API-024 — Booking history and booking details

- **Status:** REVIEW — own list hydration exists; response schema/detail endpoint unverified.
- **Runtime notes (2026-12-17):** staging OpenAPI confirms `GET /bookings/me` and `GET /bookings/me/{bookingId}` (anon `401`); local runtime returned `500` for `/bookings/me` while `/bookings/me/{bookingId}` worked, so list payload mapping still needs a real staging booking to verify.
- **Objective:** Show only backend-owned bookings with accurate statuses and available metadata, without mock joins in live.
- **Scope:** `GET /bookings/me`, optional `GET /bookings/me/{bookingId}` detail wrapper/service, list view mapping/empty/error; no admin ledger.
- **Dependencies:** API-002/003 response confirmation; API-008/010 auth; API-018 for real movie/showtime metadata; API-025/031 for hydration.
- **Files likely modified:** `src/services/cinemaService.js`, `MyTicketsPage.jsx`, `bookingUtils.js`, maybe new booking adapter module.
- **Implementation steps:** Confirm response envelope; normalize statuses PENDING_PAYMENT/CONFIRMED/CANCELLED/EXPIRED; separate upcoming/past accurately (paid confirmed vs pending payment vs expired/cancelled); don't show "Paid" or ticket pass for unpaid; map numeric showtime to real metadata once catalog API exists or show neutral IDs; surface item/ticket partial failures instead of silently empty when material; provide `getMyBooking(id)` only when needed/approved.
- **Acceptance criteria:** Only own bookings displayed from `/bookings/me`; statuses visually accurate; no mock movie titles/hall names attached to real numeric IDs; server error shows retry; detail response handled per verified schema.
- **Testing instructions:** Live test user with pending/confirmed/expired/cancelled bookings; inspect list payload/UI mapping; request another user's ID negative if detail added; mock seeded ledger still works; `npm run lint`.

### API-025 — Booking items

- **Status:** REVIEW — live booking-item & metadata hydration hardened (2026-12-17); awaiting live staging fixtures.
- **Implementation notes (2026-12-17):** `bookingsApi.js` tracks `itemsLoadFailed`/`ticketsLoadFailed` explicitly instead of silently substituting `[]`, and enriches live bookings/items with cached `GET /showtimes/{id}`, `GET /auditoriums/{id}`, and `GET /auditoriums/{id}/seat-layout` lookups in `documentedBookingView.js` so numeric `seatId`s map to real seat labels without inventing row/col from numeric IDs. `getMyBooking(bookingId)` now uses the same hydrated view.
- **Objective:** Reliably hydrate seat line items/prices from documented booking-items endpoint.
- **Scope:** Item retrieval/mapping, price display, relation to seats and tickets; no invented seat coordinates.
- **Dependencies:** API-024; API-018 seat layout for labels/tier; API-007.
- **Files likely modified:** `src/services/cinemaService.js` `fetchMyBookingsView`/`buildDocumentedBookingView`, possibly separate adapter module and `MyTicketsPage`.
- **Implementation steps:** Validate `{id,bookingId,showtimeId,seatId,price,createdAt}`; handle empty only for genuinely no items; distinguish fetch failure from empty; avoid deriving fake row labels from numeric IDs; map seat IDs to backend layout metadata when available; use line-item prices for totals/subtotals without inventing tax/fees not returned.
- **Acceptance criteria:** Items shown accurately for paid/pending bookings; one failed request not misrepresented as zero items; server price/currency retained; numeric seat IDs not shown as fake tier/seat labels.
- **Testing instructions:** Live fixture booking with multiple items: compare network response vs UI seat lines/prices; simulate 500/403 on items and confirm explicit degraded state; mock regression; `npm run lint`.

### API-026 — Create KHQR payments (highest priority payment-safety task)

- **Status:** BLOCKED — Bakong KHQR not implemented on backend yet; frontend booking/idempotency persistence hardened (2026-12-17).
- **Implementation notes (2026-12-17):** `paymentsApi.createPayment` defaults to runtime method key `KHQR` and translates legacy/documented `BAKONG_KHQR` → `KHQR` before `POST /payments {bookingId:Long, paymentMethod, idempotencyKey}`. `CheckoutPage.jsx` now persists `booking` and `idempotencyKey` immediately after `POST /bookings` (before `POST /payments`), reuses the persisted `idempotencyKey` on retry, gates the demo hold shortcut to `isMockApi`, adds `qrString` fallback rendering (`API-027`), and guards verification with a single-flight ref, visibility pause, and bounded attempts (`API-028`). Live Bakong payment creation/verification remains blocked until the backend implements Bakong KHQR.
- **Objective:** Create each payment attempt with a stable unique `idempotencyKey`, never duplicate or simulate success.
- **Scope:** Payment attempt state/persistence, `POST /payments` invocation, recovery after uncertain response. No automatic new attempt on failure. Coordinate with API-023 booking persistence/API-027 display.
- **Dependencies:** API-023, API-008/007; API-003 confirmation of multiple-attempt rules; API-027 for display (can be same UX review but separate acceptance).
- **Files likely modified:** `src/pages/customer/CheckoutPage.jsx`, `src/services/cinemaService.js`, new payment-attempt helper/module/tests if approved.
- **Implementation steps:** Generate cryptographically strong key per deliberate attempt before dispatch; persist `{bookingId, idempotencyKey, attemptState}` with pending booking in sessionStorage before POST; send `{bookingId:Long, paymentMethod:"BAKONG_KHQR", idempotencyKey}`; only reuse same key to reconcile/retry same unresolved attempt (server idempotency returns same payment); after terminal failure require explicit new attempt decision only if backend permits and product approves; never generate fallback key silently; disable double submit; avoid general interceptor replay for non-idempotent POST unless backend idempotency verified; never mark success from create response PENDING.
- **Acceptance criteria:** One attempt = one key ≤100 chars; repeated click/request retry/reload with unresolved attempt sends same key and yields same payment; no second payment creation on network error; terminal state does not blindly retry; request fields match docs; no simulated success.
- **Testing instructions:** Live sandbox/test backend: intercept network, inspect keys across click retries/reload; simulate response loss after server creation and confirm recovery via same key returns original payment; verify no second payment row for booking; unit tests for key persistence if test runner approved; `npm run lint`.

### API-027 — Display payment QR information

- **Status:** PENDING — basic image/MD5/amount/expiry exists; fallback/authority gaps.
- **Objective:** Show server-issued KHQR details clearly while PENDING, without implying payment completion.
- **Scope:** Payment panel rendering from persisted `PaymentQrResponse`, including image/string fallback decision, amount/currency/expiry; preserve design.
- **Dependencies:** API-026, API-007; API-002 for response details already documented.
- **Files likely modified:** `CheckoutPage.jsx`, possibly small presentational component/helper.
- **Implementation steps:** Validate `paymentId,bookingId,amount,currency,status,qrString,qrImageBase64,md5,expiresAt`; render `qrImageBase64`; if absent, use `qrString` to render QR client-side from server payload only (not fabricate payload), or show explicit unavailable state; show amount/currency/expiry from server; display PENDING label; handle expired while on screen; do not put QR string/secret into logs/URLs.
- **Acceptance criteria:** Server QR image displayed when provided; fallback encodes only server-issued `qrString`; correct amount/currency/expiry; QR alone never presented as paid; missing/corrupt QR handled; responsive layout preserved.
- **Testing instructions:** Live/contract fixtures for image + string, string only, missing both; screenshot/manual visual check; confirm UI remains PENDING before verify; `npm run lint`.

### API-028 — Verify payment status (controlled verification/polling)

- **Status:** PENDING — current REST auto-poll every 5s lacks required controls.
- **Objective:** Replace uncontrolled repeated POST verify with explicit, bounded, single-flight verification behavior.
- **Scope:** Manual verify and any automatic checks, cancellation/visibility/backoff/Retry-After/error handling; no new backend endpoint assumption.
- **Dependencies:** API-026/027; API-003 product/backend guidance on acceptable verification cadence and whether GET payment is safe passive read (response unspecified); API-007.
- **Files likely modified:** `CheckoutPage.jsx` payment status hook/helper, `apiClient.js` only if AbortSignal support needed, `cinemaService.js` verify call.
- **Implementation steps:** Single-flight guard shared by manual and auto; disable/indicate checking; only auto-check under explicit policy (for example bounded attempts/backoff with visibility pause or no auto until backend confirms); stop on unmount, expiry, terminal status, 401/session loss, or repeated errors; abort in-flight or ignore stale results; respect `Retry-After`/429 without hot loops; do not retry state-changing verify blindly after timeout/network uncertainty—reconcile with GET payment or user action only if verified; show last-checked/status note.
- **Acceptance criteria:** At most one verify request in flight per payment; manual click cannot overlap timer; no unbounded polling; stops on success/terminal/expiry/unmount; errors surface or show recoverable state; no POST retry storm on 429/5xx/network.
- **Testing instructions:** Mock timers/unit tests if approved; network throttling/offline and manual+auto overlap test; unmount during pending verify no navigation/setState issues; 429 Retry-After check; verify PENDING does not mark paid; `npm run lint`.

### API-029 — Handle payment expiration and failure states

- **Status:** PENDING — UI branches exist, backend-driven behavior not verified.
- **Objective:** Display and recover correctly from PENDING→FAILED/EXPIRED/REFUNDED and booking expiration.
- **Scope:** Terminal/non-success display, actions allowed after failure/expiry, reconciliation with booking/payment status. No invented retry/refresh endpoints.
- **Dependencies:** API-026–028; API-022; API-003 backend guidance on creating another payment attempt after failure/expiry.
- **Files likely modified:** `CheckoutPage.jsx`, payment helpers, `MyTicketsPage` status display via API-024.
- **Implementation Steps:** Map each terminal payment status distinctly; FAILED/EXPIRED disable QR/verify, show reason/message; REFUNDED not treated as newly successful; server expiry authoritative; local countdown reaching zero stops verification and indicates not confirmed, optionally reconcile once; do not claim seats released until server policy known; if new attempt allowed, require explicit user action/new key/payment attempt; booking EXPIRED/CANCELLED reflected in tickets history.
- **Acceptance criteria:** Each status has correct non-ambiguous UI and stops further auto requests; no success from QR creation/local expiry; expired booking not payable/pass-active; recovery path matches verified backend; pending session storage cleared/retained appropriately.
- **Testing instructions:** Contract fixtures/backend sandbox for each terminal status and expiry mid-payment; simulate local countdown zero then backend confirm; reload state; verify no new POST after terminal; `npm run lint`.

### API-030 — Handle successful and late-success payments

- **Status:** PENDING — branches treat SUCCESS/SUCCESS_LATE as confirmed; issuance flow not verified end-to-end.
- **Objective:** On verified success/late success, reflect authoritative booking status and load issued tickets reliably.
- **Scope:** Success transitions/navigation, ticket issuance availability timing, late success messaging; no bypass for failed/refunded.
- **Dependencies:** API-026–029, API-031/033; API-003 confirmation of late-success booking state/ticket issuance timing.
- **Files likely modified:** `CheckoutPage.jsx`, `MyTicketsPage.jsx`, `cinemaService.js` booking/ticket hydration.
- **Implementation steps:** Only server verify response with SUCCESS or SUCCESS_LATE and booking state from server considered paid; show explicit confirmed state/message including late success as backend defines; persist completed booking only as needed then navigate; MyTickets fetch paid bookings/tickets, handle issuance lag with bounded refresh/retry UI not payment re-verification loops; never create client tickets; clear hold/pending storage only after success acknowledged.
- **Acceptance criteria:** SUCCESS and SUCCESS_LATE display confirmed only from backend verify; tickets shown are server-issued; tickets pending issuance show accurate loading/empty/retry state, not fake QR; REFUNDED/FAILED never navigate as success; refresh/reload after success restores from history.
- **Testing instructions:** Backend sandbox success and late-success scenarios if supported; confirm verify response then `/bookings/me`, `/bookings/{id}/tickets`, QR; simulate ticket list delay; reload My Tickets; `npm run lint`.

### API-031 — Retrieve customer tickets

- **Status:** REVIEW — hydration via own bookings exists; issuance/pass gating unsafe.
- **Objective:** Display only issued tickets belonging to signed-in customer with accurate statuses.
- **Scope:** Ticket list retrieval via documented `/tickets/me` and/or `/bookings/{id}/tickets`; separate ticket objects from booking items; gate pass UI on issued ticket. No refund support unless contract appears.
- **Dependencies:** API-002/003 response confirmation; API-024/025; API-030; authenticated user from API-010; API-018 for event metadata.
- **Files likely modified:** `src/services/cinemaService.js`, `MyTicketsPage.jsx`, `bookingUtils.js`.
- **Implementation Steps:** Confirm ticket UUID/numeric fields and envelope; map `{id,bookingItemId,checkedIn,checkedInAt}`; show passes only for paid confirmed bookings with issued tickets; for PENDING_PAYMENT show payment-pending state, not Paid/pass; separate checked-in ticket status from booking display; handle empty/partial errors; keep mock demo behavior in mock mode only; no client ticket creation.
- **Acceptance criteria:** Unpaid/expired/cancelled bookings never display valid boarding pass or "(Paid)"; issued tickets each map to correct seat/item; checkedIn reflects server; only own tickets; errors/loading/empty visible.
- **Testing instructions:** Live test bookings pending/confirmed/expired/cancelled with tickets; inspect network/UI; simulate items/tickets error; verify checked-in ticket displays used state; mock seeded passes regression; `npm run lint`.

### API-032 — Retrieve ticket details

- **Status:** PENDING — service method exists, no dedicated UI consumer.
- **Objective:** Support fetching one own ticket by numeric ticket ID for detail/refresh if needed; contract validation.
- **Scope:** Service wrapper and optional use in detail/pass if approved; no new screen design required unless product asks.
- **Dependencies:** API-031, API-007; API-002 response confirmation.
- **Files likely modified:** `src/services/cinemaService.js`, possible ticket detail/pass state consumer.
- **Implementation Steps:** Validate numeric ID; GET `/tickets/{id}`; handle 404 for missing/unowned uniformly; map checkedIn/checkedInAt without assuming event fields; use only where UI needs authoritative ticket state.
- **Acceptance criteria:** Returns documented ticket fields for own ticket; 404 normalized without leaking ownership; no nonnumeric mock ID sent live.
- **Testing instructions:** Live/contract fixture own ticket 200, other/missing ticket 404; mock regression; `npm run lint` if code changed.

### API-033 — Retrieve protected ticket QR images

- **Status:** REVIEW — protected PNG blob fetch exists; unsafe client fallback/error UX.
- **Objective:** Render only authenticated server-streamed QR PNG for eligible issued tickets; never synthesize live passes.
- **Scope:** `getTicketQrImage`, BoardingPassCard QR rendering/loading/error/retry/download, cache/no-store compliance, no client generation in live.
- **Dependencies:** API-031, API-008/010, API-007; runtime confirmation 401/403/404/409 behaviour.
- **Files likely modified:** `MyTicketsPage.jsx`, `src/services/cinemaService.js`, possibly QR component helper.
- **Implementation Steps:** Request `/tickets/{id}/qr` with Bearer, `responseType:"blob"`, Accept image/png; verify Blob type/error JSON handling; create/revoke object URLs or controlled data URLs without persistent storage; track loading/error separately; live mode only show QR for server-issued unused paid tickets; remove `QRCodeSVG` fallback in REST mode (keep mock-only generation clearly gated); handle blob image error; retry explicit; cancel/ignore stale on unmount/ticket change; checked-in/expired/refunded show status not QR; don't log/store QR payload.
- **Acceptance criteria:** Live eligible ticket displays server PNG; pending/unissued/checked-in tickets show no substitute QR; fetch failure shows explicit unavailable/retry, never locally generated QR; revoked/expired returns handled; no stale image when switching tickets/accounts; memory URLs cleaned.
- **Testing instructions:** Live/contract sandbox eligible ticket screenshot/network inspect PNG; deny 401/403, missing 404, used/conflict; offline/failure UI; inspect storage/cache no QR; mock mode still shows demo pass; `npm run lint`.

### API-034 — Staff/admin ticket check-in

- **Status:** PENDING — direct scanned-code service path exists; ledger/refresh/audit incomplete.
- **Objective:** Reliable scanner/admin check-in using documented single-use `TKT-` ticket code and accurate result UI.
- **Scope:** `POST /tickets/check-in`, scanner role access, result/error feedback, refresh authoritative ticket/booking state after success; remove/hide legacy live `/admin/bookings/:id/verify-qr` path.
- **Dependencies:** API-015 role alignment, API-031/033/032 for status display, API-007, API-010; API-003/G-06 staff read endpoints decision.
- **Files likely modified:** `GateScannerModal.jsx`, `AdminBookingsPage.jsx`, `cinemaService.js`, `AdminSidebar`/routes if scanner dedicated view.
- **Implementation Steps:** Only STAFF/ADMIN path; send `{ticketCode}` from scanned QR; rely on backend to enforce window 30 min before to 15 min after, single use, paid/valid booking; prevent duplicate submissions/races; display backend rejection message for 400/401/403/404/409/429; on 200 use returned ticketId/bookingItemId/checkedIn/checkedInAt/checkedInBy/message; update only from verified response or refetch authoritative data; if staff cannot list all tickets, show admitted-by-backend result without inventing ledger row; keep audit trail local or clearly label non-persistent; do not send order ID/seat ID as ticketCode; remove legacy live verify-qr call.
- **Acceptance criteria:** Valid TKT scan once succeeds, replay rejected 409, customer token rejected 403, outside window rejected 409, unpaid/cancelled rejected; UI reflects success/failure distinctly; no fallback mock admission live; no undocumented backend call.
- **Testing instructions:** Live sandbox: issued test ticket, scanner role scan inside window; repeat scan; try CUSTOMER/expired/wrong code; inspect network payload/status and UI; `npm run lint`.

### API-035 — Customer booking journey end-to-end testing

- **Status:** PENDING — dependent on backend contracts and prior implementations.
- **Objective:** Verify real customer journey from catalog to ticket QR without mocks or invented data.
- **Scope:** Test plan/evidence and defect reporting; fixes only in separate approved tasks unless trivial approved scope.
- **Dependencies:** API-018–034; backend seed/fixture; API-036 auth.
- **Files likely modified:** Test evidence docs only unless defects assigned.
- **Implementation steps:** With isolated test accounts/data select real movie/showtime/seat; hold; create booking; create KHQR; verify pending and success using approved sandbox payment method (never simulate live success); tickets + QR; reload at key steps; verify seat availability; repeat cancel/expiry paths.
- **Acceptance criteria:** Full documented workflow passes live; statuses/totals/IDs match backend at each step; failures logged with reproducible evidence; no mock data observed in REST mode.
- **Testing instructions:** Browser network/DevTools + backend logs for each step; record test matrix/status; verify mock mode unaffected separately.

### API-036 — Authentication and authorization testing

- **Status:** PENDING.
- **Objective:** Verify auth/session/CSRF and role enforcement across real backend and UI.
- **Scope:** Auth matrix and authorization tests; no new features.
- **Dependencies:** API-008–015, API-034; backend available.
- **Files likely modified:** Test evidence/checklists/progress docs; defects assigned separately.
- **Implementation steps:** Test register/login/logout/logout-all/refresh/forgot/reset/verify/resend if configured; inspect cookies/storage/headers; expire/tamper tokens; roles CUSTOMER/STAFF/ADMIN against UI/API; test CSRF negative and rate-limit behavior; account ownership isolation.
- **Acceptance criteria:** Tokens not persisted in Web Storage; HttpOnly cookie flags verified server-side; CSRF works on protected mutations; 401/403/409 handled; roles enforced by backend and UI appropriate.
- **Testing instructions:** Browser + curl cookie-jar matrix for roles/endpoints; network log redaction; `npm run lint`/build approved.

### API-037 — Error handling and edge-case testing

- **Status:** PENDING.
- **Objective:** Verify consistent safe handling of errors, races, expiry, network loss and stale state.
- **Scope:** Focused negative/edge test matrix across documented flows.
- **Dependencies:** API-026–034, API-007; backend/error fixtures or controllable proxy allowed by team.
- **Files likely modified:** Test evidence/progress; bug fixes in separate tasks.
- **Implementation Steps:** Test double-submit holds/payments, concurrent seat contention, expired token during mutation, CSRF failure 403, 409 conflicts, 429 Retry-After, 500/no response during payment create/verify, offline transition, reload mid-checkout, invalid QR, duplicate check-in, unmount during fetch, stale request after date/account change.
- **Acceptance criteria:** No duplicate charges/bookings/tickets from retries; no simulated success; no infinite request loops; user gets clear recoverable messaging; logs contain no tokens/QR secrets/pan.
- **Testing instructions:** Network throttling/offline devtools + backend logs, approved fake timers/unit tests if test tooling approved; document each case expected/actual.

### API-038 — Regression testing

- **Status:** PENDING.
- **Objective:** Confirm existing design/features/mock demo remain functional while REST mode is safe/isolated.
- **Scope:** Full relevant regression set, lint/build, mock and live modes; no new features.
- **Dependencies:** API-035–037 and approved feature changes.
- **Files likely modified:** Test evidence/progress docs only unless assigned bug fix.
- **Implementation Steps:** Run lint/build and any added tests; smoke mock customer/staff/admin flows and seeded pages; smoke live verified scope; check responsive key pages; verify no mock data appears in live mode and no real API errors in default mock mode; inspect residual legacy buttons/demos.
- **Acceptance criteria:** Lint/build pass; tests executed recorded; mock demo flows pass; live verified scope passes; no regressions in design/navigation/QR demo; known backend blockers documented.
- **Testing instructions:** `npm run lint`, approved `npm run build`/build command; manual browser matrix mock vs REST; capture results with dates/environment.

### API-039 — Final integration documentation and tracker update

- **Status:** PENDING.
- **Objective:** Finalize progress/mapping/docs with verified statuses, residual gaps and operating instructions.
- **Scope:** Documentation only after verification tasks approved/completed.
- **Dependencies:** API-035–038; user review decisions.
- **Files likely modified:** `API_INTEGRATION_PROGRESS.md`, `API_INTEGRATION_MAPPING.md`, `docs/API_SPEC.md`, `docs/ai/contracts.md`, `docs/TASK_TRACKER.md`/Sheet only per authorized tracker workflow.
- **Implementation Steps:** Update statuses/evidence, remove stale claims, record backend unresolved gaps/anomalies, document env/run/test instructions, update tracker only if task is tracked and accessible, capture next steps.
- **Acceptance criteria:** Docs match actual code/runtime evidence; statuses consistent; no unsupported "live ready" claims; residual blockers/risks and next tasks clear.
- **Testing instructions:** Cross-check mapping/status against code and test evidence; markdown link/path review; confirm no secrets or `.env` content included.

## 11. Dependencies and Recommended Order

1. **API-008 → API-009 → API-010** auth transport/CSRF/session restore security foundation. API-008 recommended first.
2. **API-007/API-015/API-012** error/auth lifecycle/RBAC so failures and roles behave correctly.
3. **API-026–API-030** payment safety on documented contract; requires API-023 booking and persisted attempt state. API-026 and API-028 before any live payment demo.
4. **API-031–API-034** ticket issuance/QR/check-in accuracy after auth/payment; API-031/033 also urgent UI safety corrections because current code can show paid/pass UI for unpaid pending bookings.
5. **API-018 → API-019 → API-020 → API-021 → API-022** catalog/seat-hold unlock; API-018–021 endpoint adapters are implemented (REVIEW) and need seeded staging auditorium/showtime/hold fixtures to verify live; API-022 release/expiry handling remains PENDING.
6. **API-002/API-003** runtime OpenAPI confirmed on staging (API-002 REVIEW); backend-owned gaps remain tracked in API-003 BLOCKED. Do not block isolated auth/ticket safety work on catalog APIs unless runtime backend testing is required; mark those tasks BLOCKED rather than guessing.
7. **API-005/006/011/023/024/031/033** baseline review items and API-016 genres can be scheduled when they support the above without widening scope.
8. **API-035–039** only after implemented scope and backend fixtures exist.

## 12. Next Recommended Task

**API-009 — CSRF bootstrap and cookie lifecycle.**

Why next: API-008 removed persisted live JWTs and hardened the refresh path, but the CSRF helper still caches one token without single-flight bootstrap or invalidation at rotation/logout/session boundaries. API-009 should finish that lifecycle before API-010 adds cookie-only reload restoration. API-008 and the showtime/schedule/seat/payment endpoint mappings are in REVIEW awaiting user review; do not mark them Done until the user approves. To finish live verification of API-018–021, seed staging with an auditorium/seat layout, a future showtime, and a test user.

**Status:** API-008 + API-002/018/019/020/021 implemented and in REVIEW; API-026 IN PROGRESS. API-009/API-010 and later tasks remain pending unless a new assignment starts them.
