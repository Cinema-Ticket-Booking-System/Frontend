# Data and Service Contracts

Source of truth: `src/data/*.json` + `src/services/cinemaService.js` + `src/utils/hallLayout.js`.
Full ERD and derivation rules: [docs/DATA_MODEL.md](../DATA_MODEL.md).

> **Single-source rule:** JSON stores facts only. Labels, capacity, occupancy, seat
> inventory, pricing breakdowns, dashboard KPIs and availability are derived by the
> service so two screens can never disagree.

## Shared types

```ts
type Role = "customer" | "scanner" | "admin";
type SeatStatus = "AVAILABLE" | "SELECTED" | "HELD" | "SOLD" | "BLOCKED";
type MovieStatus = "NOW_SHOWING" | "COMING_SOON" | "ARCHIVED";
type SessionStatus = "Available" | "Filling" | "Sold Out" | "Scheduled" | "Cancelled";
type Tier = "STANDARD" | "SWEET_SPOT" | "VIP_RECLINER" | "ADA_ACCESSIBLE";

interface Matrix {
  rows: string[];
  columns: number;
  aisleAfterColumn: number;
}
interface TierPrice {
  label: string;
  price: number;
}
```

## src/data/movies.json — Movie[]

15 titles (4 `NOW_SHOWING`, 11 `COMING_SOON`). `durationMinutes`, `rottenTomatoesScore`
and `trailerUrl` are nullable for unreleased titles; `cast` may be omitted.

```ts
interface Movie {
  id: string | number; // numeric Long in live API mode
  title: string;
  slug: string;
  posterUrl: string;
  durationMinutes: number | null;
  director: string;
  cast?: string[];
  rating: string;
  rottenTomatoesScore: number | null; // live: movieScore * 10
  movieScore?: number | null; // live API score, 0–10
  genreIds?: number[]; // live API genre IDs
  classificationId?: number | null;
  classificationCode?: string;
  classificationName?: string;
  genres: string[];
  formats: string[];
  status: MovieStatus; // live ENDED maps to ARCHIVED
  releaseDate: string; // YYYY-MM-DD
  synopsis: string; // live API description
  trailerUrl?: string | null;
  distributor: string;
  revenueSplitPercent: number | null;
  dcpStatus: "Ingested" | "Media Loaded" | "KDM Pending" | "Awaiting DCP";
  runWeeks: number;
}
```

Sample record:

```json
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
  "runWeeks": 4
}
```

`getMovies()` / `getMovieById()` add **derived** fields used by admin telemetry and the
catalog: `hallCount`, `hallNames`, `screeningsPerWeek`, `avgOccupancyRate`,
`grossVelocity` (weekly gross) and `nextScreening`.

### Live movie API mapping (`VITE_USE_MOCK_API=false`)

- `movieMappers.toApiMovieRequest` builds the backend `MovieRequest`:
  `{ title, description, durationMinutes, posterUrl?, status, director, movieScore, releaseDate?, trailerUrl?, dcpStatus, classificationId, genreIds }`.
  `description` comes from `synopsis`; `movieScore` is `0–10` (`rottenTomatoesScore / 10`);
  `status` maps UI `ARCHIVED` ↔ API `ENDED`; `dcpStatus` maps friendly labels to
  `AWAITING_DCP | MEDIA_LOADED | INGESTED`; `genreIds` and `classificationId` are numeric IDs
  from `GET /genres` and `GET /classifications`.
- `movieMappers.mapApiMovie` maps `MovieResponse`: `classificationCode` → `rating`,
  `genres[].name` → `genres`, `genres[].id` → `genreIds`, `description` → `synopsis`,
  `movieScore * 10` → `rottenTomatoesScore`; derived telemetry fields default to empty/zero.
- The admin form loads live genres/classifications, can create missing records through
  `POST /genres` / `POST /classifications`, hides mock-only fields (`formats`, `distributor`,
  `revenueSplitPercent`) in live mode, and uses `PATCH /movies/{id}/status` for archive/restore.

## src/data/halls.json — Hall[]

Stored layout only. `totalSeats`, `bookableSeats`, `calculatedMaxGross` and `utilization`
are derived from `matrix` / `pricingTiers` / `seats` by `enrichHall()`.

```ts
interface Hall {
  id: string;
  name: string;
  code: string; // HALL 01
  tag: string; // IMAX Laser | VIP Lux | Standard
  status: string;
  features: string[];
  curvedScreenLabel: string;
  specs: { spacing: string; aisle: string; incline: string };
  pricingTiers: Record<Tier, TierPrice>;
  matrix: Matrix;
  /** Optional per-seat layout persisted by updateHallLayout (T-24/T-25). */
  seats?: {
    id: string;
    row: string;
    col: number;
    tier: Tier;
    price: number;
    status: SeatStatus;
    accessible: boolean;
  }[];
}
```

Capacity is always `matrix.rows.length × matrix.columns` (Hall 1 = 128, Hall 2 = 48,
Hall 3 = 96; facility total = 272).

Live halls are normalized by `hallsApi.mapAuditoriumToHall()`: `AuditoriumView`
(`matrix`, `seats`, `pricingTiers`, title-cased `status`, `specs` labels) maps 1:1;
`AuditoriumResponse` (POST/PUT `/auditoriums`, which omits `matrix`/`seats`) synthesizes
`matrix` from `rowCount`/`columnCount`/`aisleAfterColumn`, derives `specs` strings from
`seatSpacingMm`/`aisleWidthMm`/`inclineDegrees`, and computes totals with
`computeHallTotals()`. Creating an auditorium does not create seats in the backend, so
`AdminAuditoriumsPage` immediately calls `updateHallLayout()` with the initial draft and
keeps the save button enabled to retry if that second call fails. Editing specs
(`PUT /auditoriums/:id`) sends the stored matrix dimensions + tiers unchanged so the
backend never rejects a shrink below stored seats; resizing/tier edits go through
`PUT /admin/auditoriums/:id/layout`.

## src/data/showtimes.json — ShowtimeSchedule

A rolling 7-day window (`2026-12-05` … `2026-12-11`). Only schedule facts are stored.

```ts
interface Session {
  id: string; // unique across the whole window
  movieId: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  basePrice: number;
}

interface ShowtimeDay {
  date: string; // YYYY-MM-DD
  halls: { hallId: string; sessions: Session[] }[];
}

interface ShowtimeSchedule {
  date: string; // published/default day = days[0].date
  timelineWindow: { startHour: number; endHour: number; stepMinutes: number };
  days: ShowtimeDay[]; // oldest first
}
```

Derived per session by `decorateSession()`: `date`, `movieTitle`, `moviePosterUrl`,
`hallName` (`Hall 1`), `tag`, `capacity`, `occupancyPercent`, `bookedSeats`,
`availableSeats`, `status`, `grossRevenue`.

Day KPIs (`scheduledShows`, `occupancyPercent`, `dayGross`, `sanitizationPercent`) are
computed by `buildDayKpis()`; collisions are computed in the scheduler UI.

## src/data/bookings.json — Booking[]

Order facts only. Display metadata, seat details and totals are hydrated.

```ts
interface Booking {
  orderId: string;
  ticketCode: string;
  holdCode: string;
  showtimeId: string;
  seats: string[];
  status: "CONFIRMED" | "HELD" | "CHECKED_IN" | "REFUNDED";
  source: string;
  accountId?: string | null;
  accountEmail?: string | null;
  customer: { name: string; email: string; phone: string };
  payment: { method: string; transactionId: string; gateway: string };
  gateValidation: {
    validated: boolean; // true only when every seat has been admitted
    timestamp: string; // most recent admission
    turnstile: string;
    checkedInSeats: string[]; // per-seat gate admissions (QR passes are per seat)
    seatValidations: Record<string, { timestamp: string; turnstile: string }>;
  };
  refundReason?: string;
  refundedSeats: string[]; // per-seat refunds (QR passes are per seat)
  seatRefunds: Record<string, { timestamp: string; reason: string; amount: number }>;
  holdExpiresInSeconds?: number; // HELD rows only
}
```

`hydrateBooking()` adds:

```ts
interface HydratedBooking extends Booking {
  movieId: string;
  movieTitle: string;
  posterUrl: string;
  rating: string;
  durationMinutes: number | null;
  format: string;
  hallId: string;
  hall: string; // Hall 1
  hallName: string; // IMAX Grand Theater
  date: string;
  showtime: string; // HH:mm
  endTime: string;
  seatDetails: { id: string; row: string; col: number; tier: Tier; price: number; status: SeatStatus; accessible: boolean }[];
  pricingBreakdown: {
    ticketCount: number;
    subtotal: number;
    imaxSurcharge: number;
    serviceFee: number;
    tax: number;
    total: number;
  };
}
```

All ten seeded bookings point at sessions in the 7-day window and real seats in their hall.

## Derived: SeatMap (`getSeatMap(showtimeId)`)

```ts
interface Seat {
  id: string;
  row: string;
  col: number;
  tier: Tier;
  price: number;
  status: "AVAILABLE" | "HELD" | "SOLD" | "BLOCKED";
  accessible: boolean;
}
interface SeatMap {
  showtimeId: string;
  movieId: string;
  movieTitle: string;
  hallId: string;
  hallName: string; // "Hall 1 — IMAX Grand Theater"
  showtimeLabel: string; // "Dune: Part Two (IMAX Laser) • Today, Dec 5 • 10:30 • 68/128 seats (53% Booked)"
  curvedScreenLabel: string;
  holdDurationSeconds: number; // 300
  matrix: Matrix;
  pricingTiers: Record<Tier, TierPrice>;
  seats: Seat[];
}
```

Seat inventory is generated deterministically from the session id + `basePrice`, then
overlaid with booking statuses. `holdSeats`/`releaseSeats` mutate that in-memory inventory.

## Derived: Dashboard (`getDashboardMetrics({ date })`)

```ts
interface Dashboard {
  date: string;
  availableDates: { date: string; label: string }[]; // published window
  hallFilters: { id: string; hallKey: string; label: string; totalSeats: number }[];
  systemStatus: { online: boolean; node: string; activeHalls: number; mode: string; date: string };
  kpis: {
    totalBookings: { value: number; deltaPercent: number; subtext: string };
    confirmedSales: { value: number; currency: "USD"; deltaAmount: number; subtext: string };
    occupancyRate: { ratePercent: number; capacity: number; peakTime: string };
  };
  turnoverAlert: {
    movieId: string; movieTitle: string; hall: string;
    status: string; subtext: string; countdownText: string;
    turnstileFlow: {
      gateHealthPercent: number; totalEntries: number;
      flowDistribution: number[]; buckets: { label: string; entries: number }[];
    };
  } | null;
  showtimesOccupancy: {
    id: string; movieId: string; movieTitle: string; format: string; posterUrl: string;
    hallId: string; hall: string; hallName: string; time: string; price: number;
    occupancy: { booked: number; total: number; percentage: number };
    status: SessionStatus;
  }[];
}
```

There is no `dashboard.json`; every field is derived from the published schedule,
halls, seat inventory and bookings.

## src/data/users.json — User[]

```ts
interface User {
  id: string;
  name: string;
  email: string;
  password: string;
  role: Role;
  token: string;
  refreshToken?: string; // mock-only; REST refresh token comes from the auth response
  phone?: string;
  avatarUrl?: string;
  cinePassBalance?: number;
  assignedGate?: string;
  title?: string;
  badge?: string;
}
```

## cinemaService methods

`USE_MOCK_API = import.meta.env.VITE_USE_MOCK_API !== "false"` — mock by default; only
literal `"false"` calls REST. Mock promises resolve after 150 ms; REST uses `apiClient`
(`API_BASE_URL`, in-memory Bearer access token, `withCredentials`). Live REST branches
live in domain modules under `src/services/api/`; mock branches live under
`src/services/mock/`. `cinemaService.js` stays the public facade and only dispatches
between them.

`apiClient` (`src/services/apiClient.js`) resolves the base URL local-first: in dev a
`localhost` `VITE_API_BASE_URL` (or none) becomes the relative `/api/v1`, which
`vite.config.js` proxies to `VITE_API_PROXY_TARGET` (default `http://localhost:8080`) so
the HttpOnly `refresh_token` and `XSRF-TOKEN` cookies stay same-origin. Remote hosts are
used verbatim. A `401` on any non-auth request triggers one shared `POST /auth/refresh`
(CSRF header from `GET /auth/csrf`); the new access token replaces the module-memory
token and the original request is replayed once. A failed refresh clears memory and emits
`cinelux:auth-session` `{ type: "expired" }` once.

Auth wiring maps backend roles (`ADMIN | STAFF | CUSTOMER`) to UI roles
(`admin | scanner | customer`) and `AuthResponse.accessToken` to `token`. Live login
stores the access token in module memory only; the refresh token stays in the backend's
HttpOnly cookie and is never read into JS.

| Method (exact params) | Return | Mock behavior | REST endpoint |
| --- | --- | --- | --- |
| `getUsers()` | `Promise<User[]>` | users.json + registered users (localStorage) | `GET /users` |
| `login({ email, password })` | `Promise<{ user, token }>` | email case-insensitive; rejects invalid credentials | `POST /auth/login` → `{accessToken, tokenType, expiresIn, user}`; maps `accessToken`→`token` + role |
| `register({ name, email, password, phone })` | `Promise<{ user, token }>` | rejects duplicates; role customer; persists | `POST /auth/register` (201, no token) then auto `POST /auth/login`; only `name/email/password` are sent |
| `logout()` | `Promise<void>` | clears local/mock session | `POST /auth/logout` (CSRF header, cookie-bearing) then clears memory session and legacy/mock auth keys |
| `forgotPassword({ email })` | `Promise<{ message, expiresInSeconds, demoResetToken? }>` | generic success; stores a 15-minute mock token for known emails and returns it as `demoResetToken` | `POST /auth/forgot-password` (CSRF header) → generic `message`; no account enumeration |
| `resetPassword({ token, newPassword, confirmPassword })` | `Promise<{ message }>` | validates the stored mock token (expiry + single use) and updates the mock password | `POST /auth/reset-password` (CSRF header) → `{ message }`; invalid/expired token message surfaced inline |
| `fetchMe()` | `Promise<User \| null>` | resolves `null` (mock session already carries the user) | `GET /users/me`; used to validate a restored token |
| `getMovies({ status, search, page, size, sort, ... } = {})` | `Promise<Movie[]>` | filters + derived schedule telemetry | `GET /movies` (Spring `PageMovieResponse`; live flattens `content`) |
| `getMovieById(id)` | `Promise<Movie \| null>` | enriched catalog record | `GET /movies/:id` |
| `createMovie(payload)` | `Promise<Movie>` | normalizes + prepends to the catalog | `POST /movies` (`MovieRequest`) |
| `updateMovie(id, payload)` | `Promise<Movie>` | merges and re-enriches; status-only patches use status endpoint | `PUT /movies/:id` / `PATCH /movies/:id/status` |
| `updateMovieStatus(id, status)` | `Promise<Movie>` | updates status in the mock catalog | `PATCH /movies/:id/status` |
| `deleteMovie(id)` | `Promise<Movie \| null>` | removes from the catalog | `DELETE /movies/:id` (204) |
| `importMovies(list)` | `Promise<Movie[]>` | upserts a batch (bulk import) | sequential live `POST /movies` using resolved genre/classification IDs |
| `getGenres()` | `Promise<{ id, name, description }[]>` | derived unique genres from movies.json + session additions | `GET /genres` |
| `createGenre({ name, description? })` | `Promise<Genre>` | appends to mock genre registry | `POST /genres` |
| `getClassifications()` | `Promise<{ id, code, name, description }[]>` | static mock rating codes | `GET /classifications` |
| `createClassification({ code, name, description? })` | `Promise<Classification>` | appends to mock classification registry | `POST /classifications` |
| `getMovieShowtimes(movieId, { date } = {})` | `Promise<{ movieId, date, dates[], halls[] }>` | future sessions and auditorium metadata; seat availability is explicitly unknown | `GET /showtimes` + `GET /auditoriums` (runtime also has `GET /movies/{id}/showtimes`) |
| `getDashboardMetrics({ date } = {})` | `Promise<Dashboard>` | derives day KPIs/rows/turnover alert | `GET /admin/dashboard/metrics` |
| `getHalls()` | `Promise<Hall[]>` | auditorium list; mock enriches `halls.json`, live maps each `AuditoriumView` via `mapAuditoriumToHall`; live scheduler joins by numeric auditorium ID | `GET /auditoriums` |
| `createHall(payload)` | `Promise<Hall>` | ADMIN; mock appends a `halls.json`-shaped hall (unique name/code), live sends `AuditoriumRequest` (`name`, `code`, `tag`, `status` enum, features, `seatSpacingMm`, `aisleWidthMm`, `inclineDegrees`, `rowCount`, `columnCount`, `aisleAfterColumn`, `pricingTiers`) and maps the `AuditoriumResponse`; does not create seats | `POST /auditoriums` |
| `updateHall(hallId, payload)` | `Promise<Hall>` | ADMIN; mock merges metadata/specs while keeping the stored layout & valid seats, live sends `AuditoriumRequest` with unchanged matrix dimensions + tiers and maps `AuditoriumResponse` | `PUT /auditoriums/:id` |
| `updateHallLayout(hallId, layoutPayload)` | `Promise<Hall>` | merges matrix/tiers/seats and returns enriched hall; live normalizes `LayoutRequest` (uppercased matrix rows/seat ids, only documented seat fields, rounded 2-dp money) and maps the returned `AuditoriumView`; the page falls back to the just-saved layout if a response omits seats | `PUT /admin/auditoriums/:id/layout` |
| `getShowtimes({ date } = {})` | `Promise<ShowtimeDay>` | joins schedule facts to showtime titles/status and auditorium metadata; live occupancy/revenue remain unknown | `GET /schedule?from=YYYY-MM-DD&to=YYYY-MM-DD` + `GET /showtimes` + `GET /auditoriums` |
| `getShowtimeWeek({ date } = {})` | `Promise<{ weekStart, timelineWindow, days }>` | seven-day range starting at `date`, using the same live joins as the day view | `GET /schedule?from=YYYY-MM-DD&to=YYYY-MM-DD` + `GET /showtimes` + `GET /auditoriums` |
| `createShowtime(payload)` | `Promise<Session>` | sends numeric movie/auditorium IDs, local cinema date/time (`Asia/Phnom_Penh`) and base price | `POST /showtimes` (`ShowtimeRequest`) |
| `updateShowtime(id, patch)` | `Promise<Session>` | fetches current values before the backend's full-body update; status uses its dedicated endpoint; unsupported mock-only fields are rejected | `GET /showtimes/:id` then `PUT /showtimes/:id`, or `PATCH /showtimes/:id/status` |
| `deleteShowtime(id)` | `Promise<null>` | permanently deletes the showtime; use status cancellation when preserving a cancellation record is required | `DELETE /showtimes/:id` |
| `getSeatMap(showtimeId)` | `Promise<SeatMap \| null>` | mock: derived matrix + inventory + pricing. Live: layout seats from showtime + auditorium + seat-layout, unavailable numeric IDs → `SOLD`, price = showtime `basePrice`, 401/403 → sign-in message | `GET /showtimes/{id}` + `GET /auditoriums/{id}` + `GET /auditoriums/{id}/seat-layout` + `GET /seat-holds/showtimes/{id}/unavailable-seats` (runtime has no `/showtimes/{id}/seats`) |
| `holdSeats(showtimeId, seatIds)` | `Promise<SeatHoldResponse[]>` (live) / `{ holdCode, ... }` (mock) | mock legacy behavior; live resolves labels such as `A1` via auditorium seat layout to numeric seat IDs and posts `{showtimeId:Long, seatIds:Long[]}`, returning `holdGroupId`/`expiresAt` | `POST /seat-holds` (runtime has no `/showtimes/{id}/hold`) |
| `releaseSeats` / `releaseShowtimeSeats` | `Promise<...>` | legacy label-based release is not in runtime OpenAPI: live helpers throw `501 UNSUPPORTED_LIVE_ENDPOINT`; use `releaseHoldGroup(holdGroupId)` → `DELETE /seat-holds/group/{holdGroupId}` | — |
| `getBookings(params = {})` | `Promise<HydratedBooking[]>` | ledger + persisted orders; account/status/date/search filters | `GET /bookings` |
| `createBooking(payload)` | `Promise<HydratedBooking>` | validates seats, derives screening/pricing, persists account orders | `POST /bookings` |
| `checkInBooking(orderId, turnstile, seatId?)` | `Promise<HydratedBooking>` | admits one seat when `seatId` is supplied, otherwise every pending seat; order becomes CHECKED_IN only when all seats are admitted | `POST /admin/bookings/:id/verify-qr` |
| `refundBooking(orderId, reason, seatIds?)` | `Promise<HydratedBooking>` | refunds the listed seats (default: every remaining seat), releases them back to the seat map; the order becomes REFUNDED only when all seats are refunded | `POST /admin/bookings/:id/refund` |
| `releaseBookingHold(orderId)` | `Promise<HydratedBooking>` | releases held seats and marks the order RELEASED | `POST /admin/bookings/:id/release` |

## Auth session, API client & query cache

- `src/services/authStorage.js` — single source for auth session state. Live mode keeps `token` and `user` in module-scoped memory only (`setAccessToken`/`clearAccessToken`/`readAccessToken`/`updateSessionUser`); it never writes tokens, users, or auth headers to Web Storage. `persistSession()` in live mode stores only the non-sensitive `cinelux_remember` UI preference. Legacy keys `cinelux_token`, `cinelux_refresh_token`, `cinelux_user` are purged on startup/session writes; mock demo sessions are isolated under `cinelux_mock_session` (localStorage vs sessionStorage per remember-me) and migrate legacy `mock-jwt-*` entries. `clearSession()` clears memory and removes legacy/mock auth keys. `notifyAuthSession()` broadcasts `cinelux:auth-session` with `{ type: "refreshed", token }` or `{ type: "expired" }`.
- `src/services/apiClient.js` — Axios instance (`VITE_API_BASE_URL`, `withCredentials: true`). The request interceptor reads the Bearer token from module memory and skips Bearer on auth calls that do not need it (`/auth/login`, `/auth/register`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/refresh`, `/auth/csrf`, `/auth/logout`, `/auth/verify-email`, `/auth/resend-verification`; `/auth/logout-all` keeps Bearer). On `401` for a non-`/auth/*` request it marks `__cineluxRetried`, performs one shared single-flight refresh (cookie + CSRF) through bare Axios, updates memory and emits `refreshed`, then replays the original request at most once. Concurrent 401s share one refresh POST; if refresh fails the shared catch clears memory, emits `expired` once, and every original call rejects; `AuthContext` listens and syncs token/clear state.
- `POST /auth/refresh` — no body; relies on the HttpOnly refresh cookie plus the
  `X-XSRF-TOKEN` header fetched from `GET /auth/csrf`; returns `{ accessToken }`
  (top level; only `accessToken` is read). No refresh token is ever read into JS.
  Frontend/mock request/response bodies: [docs/API_SPEC.md](../API_SPEC.md) §0 covers aligned documented flows. Documented backend routes: [docs/api/README.md](../api/README.md) + [Cinema_Ticket_Booking_API_Documentation.md](../api/Cinema_Ticket_Booking_API_Documentation.md); resolution status: [API_SPEC_COMPARISON.md](../api/API_SPEC_COMPARISON.md).
- `src/services/documentedMockBackend.js` — backend-shaped mock (Spring DTOs, numeric IDs, UUID `holdGroupId`, `PENDING_PAYMENT → KHQR → verify → tickets`, check-in); used by `cinemaService` for documented flows while catalog/admin modules stay on legacy mocks.
- Documented booking flows: `holdSeats` → `SeatHoldResponse[]` (`holdGroupId`); `releaseHoldGroup(holdGroupId)`; `createBooking({ holdGroupId })` → `PENDING_PAYMENT` booking; `createPayment({ bookingId, paymentMethod, idempotencyKey })` → `PaymentQrResponse` (`paymentsApi.createPayment` defaults to runtime `KHQR` and translates `BAKONG_KHQR` → `KHQR`); `verifyPayment(paymentId)`; `getMyBookings()` (hydrates `/bookings/me` with booking items + tickets); `getTicketQrImage(ticketId)`; `checkInTicket(ticketCode)`. `getPaymentsForBooking(bookingId)` calls runtime `GET /payments/me/booking/{bookingId}` (not `-seats`). Runtime-verified 2026-12-17: staging `/v3/api-docs` has no `/admin/showtimes*`, `/showtimes/{id}/seats`, `/showtimes/{id}/hold` or `/release`; showtime planner is derived from public `/showtimes` + `/auditoriums` + `/schedule` and seat map from showtime/layout/unavailable-seats. Legacy `createPosBooking` / `checkInBooking` / `refundBooking` / `releaseBookingHold` remain mock-only for old admin ledger.
- `POST /auth/login` / `POST /auth/register` — live returns `{ accessToken, user }` (top level). `loginWithBackend` stores the token in memory only and, if `user` is absent, hydrates it via `GET /users/me` with the new Bearer token; `toAuthResult()` returns `{ user, token }` with no refresh token. `AuthContext` only considers a session authenticated when both `token` and `user` exist. Server `message`/`detail`/`error` is surfaced through a plain `Error`. Mock login still returns its isolated mock session `{ user, token, refreshToken }`.
- `src/lib/queryClient.js` — shared TanStack `QueryClient`: `staleTime` 30 s, `gcTime` 5 min, no window-focus refetch, query retry up to 2 times except 400/401/403/404/422, mutations never retry. `src/main.jsx` mounts `QueryClientProvider` around `App`.

Customer ownership rules:

- `MyTicketsPage` and `CheckoutPage` require a signed-in account; both redirect to
  `/login` when `useAuth().isAuthenticated` is false.
- `MyTicketsPage` and the `CustomerNavbar` badge call
  `getBookings({ accountId: user.id, accountEmail: user.email })` and keep only rows owned
  by that account — never the full mock ledger.
- `CheckoutPage` sends `accountId` + `accountEmail`; screening metadata and prices are
  derived by the service, not by the page.
- Demo customers (`usr_customer_01`, `usr_customer_02`) own seeded bookings; HELD guest
  orders stay unowned for the admin ledger.

## Removed fixtures

`src/data/seats.json`, `src/data/seatInventory.json` and `src/data/dashboard.json` were
deleted. Seat maps, inventory and dashboard telemetry are now derived; keeping edited
copies of them was the source of stale dates (Oct 24) and mismatched hall capacities.
