# Data and Service Contracts

Source: `src/data/*.json` and `src/services/cinemaService.js`. Update every consumer when a shape changes.

## Shared types

```ts
type Role = "customer" | "scanner" | "admin";
type SeatStatus = "AVAILABLE" | "SELECTED" | "HELD" | "SOLD" | "BLOCKED";
type MovieStatus = "NOW_SHOWING" | "COMING_SOON" | "ARCHIVED";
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

15 titles shipped today (4 `NOW_SHOWING`, 11 `COMING_SOON`). Every key below exists in the file; `trailerUrl` is set on 6 of 15.

```ts
interface Movie {
  id: string;
  title: string;
  slug: string;
  posterUrl: string;
  durationMinutes: number;
  director: string;
  cast?: string[];
  trailerUrl?: string;
  rating: string;
  rottenTomatoesScore: number;
  genres: string[];
  formats: string[];
  status: MovieStatus;
  releaseDate: string;
  grossVelocity: number;
  avgOccupancyRate: number;
  synopsis: string;
}
```

Sample record (`mov_dune_p2`, all keys, `trailerUrl` last as stored):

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
  "grossVelocity": 142850,
  "avgOccupancyRate": 94.2,
  "synopsis": "Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family.",
  "trailerUrl": "https://www.youtube.com/watch?v=Way9Dexny3w"
}
```

Note: `trailerUrl` is an optional YouTube watch/youtu.be/embed/Shorts link. Admin movie create/edit imports that link instead of uploading video; file uploads are deferred to the media API. Admin `MovieFormModal` also collects `distributor`, `hallLabel`, and `screeningsPerWeek`, but those are **not persisted** into `movies.json` yet. The details page (`/movies/:id`) resolves the id via `src/utils/youtube.js` and plays it in a `youtube-nocookie.com` iframe, falling back to a YouTube search hand-off when absent.

## src/data/seats.json — SeatMap

```ts
interface Seat {
  id: string;
  row: string;
  col: number;
  tier: Tier;
  price: number;
  status: SeatStatus;
  accessible: boolean;
}
interface SeatMap {
  showtimeId: string;
  hallId: string;
  hallName: string;
  showtimeLabel: string;
  holdDurationSeconds: number;
  matrix: Matrix;
  pricingTiers: Record<string, TierPrice>;
  seats: Seat[];
}
```

## src/data/bookings.json — Booking[]

```ts
interface Booking {
  orderId: string;
  holdCode: string;
  ticketCode: string;
  showtimeId?: string;
  movieId?: string;
  hallId?: string;
  /** Screening date `YYYY-MM-DD`; present on every shipped record. */
  date?: string;
  source: string;
  status: string;
  /** Remaining hold seconds; only on HELD records (2 of 10 today). */
  holdExpiresInSeconds?: number;
  seats: string[];
  accountId?: string | null; // owning customer account (usr_customer_*)
  accountEmail?: string | null; // owning login email; delivery email stays in customer.email
  customer: { name: string; email: string; phone: string };
  movieTitle: string;
  format: string;
  hall: string;
  showtime: string;
  pricingBreakdown: {
    subtotal: number;
    imaxSurcharge: number;
    serviceFee: number;
    tax: number;
    total: number;
  };
  payment: { method: string; transactionId: string; gateway: string };
  gateValidation: { validated: boolean; timestamp: string; turnstile: string };
}
```

Sample HELD record (shows `date` + `holdExpiresInSeconds`; CONFIRMED records omit the hold fields):

```json
{
  "orderId": "BK-88417",
  "holdCode": "#HLD-84918",
  "ticketCode": "TCK-88417-HLD",
  "showtimeId": "st_01",
  "movieId": "mov_dune_p2",
  "hallId": "hall_01",
  "date": "2026-10-24",
  "source": "TEMP-HOLD",
  "status": "HELD",
  "holdExpiresInSeconds": 192,
  "customer": {
    "name": "Guest Checkout",
    "email": "guest.198.51.100@temp.cinelux.io",
    "phone": "+1 (555) 010-2400"
  },
  "movieTitle": "Dune: Part Two",
  "format": "IMAX Atmos",
  "hall": "Hall 1",
  "showtime": "19:30",
  "seats": ["H5", "H12"],
  "pricingBreakdown": { "subtotal": 32, "imaxSurcharge": 2, "serviceFee": 0.4, "tax": 2.84, "total": 37.24 },
  "payment": { "method": "Pending Auth", "transactionId": "HLD-AUTH-84918", "gateway": "Hold Engine" },
  "gateValidation": { "validated": false, "timestamp": "", "turnstile": "Hold Locked" }
}
```

## src/data/users.json — User[]

```ts
interface User {
  id: string;
  name: string;
  email: string;
  password: string;
  role: Role;
  token: string;
  phone?: string;
  avatarUrl?: string;
  cinePassBalance?: number;
  assignedGate?: string;
  title?: string;
  badge?: string;
}
```

## src/data/halls.json — Hall[]

```ts
interface Hall {
  id: string;
  name: string;
  code: string;
  status: string;
  utilization: number;
  totalSeats: number;
  bookableSeats: number;
  features: string[];
  curvedScreenLabel: string;
  specs: { spacing: string; aisle: string; incline: string };
  pricingTiers: Record<string, TierPrice>;
  matrix: Matrix;
  calculatedMaxGross: number;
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

## src/data/showtimes.json — ShowtimeSchedule / ShowtimeDay

```ts
interface Session {
  id: string; // day 0 keeps bare ids (sess_101); later days suffix `_YYYYMMDD`
  date: string; // YYYY-MM-DD, same as the owning day
  movieId: string;
  movieTitle: string;
  startTime: string;
  endTime: string;
  basePrice: number;
  occupancyPercent: number;
  status: string;
  grossRevenue?: number;
  foodAndBeverageYield?: number;
  vipPodReserve?: number;
  cleaningBufferMinutes?: number;
}
interface ShowtimeDay {
  date: string;
  kpis: {
    scheduledShows: number;
    collisionStatus: string;
    occupancyPercent: number;
    dayGross: number;
    sanitizationPercent: number;
  };
  halls: {
    hallId: string;
    hallName: string;
    tag: string;
    capacity: number;
    sessions: Session[];
  }[];
}
interface ShowtimeSchedule {
  date: string; // published/default day = days[0].date
  timelineWindow: { startHour: number; endHour: number; stepMinutes: number };
  days: ShowtimeDay[]; // explicit 7-day window, oldest first
}
```

Note: `showtimes.json` publishes an explicit multi-day schedule (`days`, 7 dates from the current box-office day) and every session carries its own `date`. `cinemaService.getShowtimes({ date })` returns the matching `ShowtimeDay` (unscheduled dates get an empty day with auditorium shells); `getShowtimeWeek({ date })` returns the Monday–Sunday `days` window for the Weekly Grid; `getMovieShowtimes()` uses the same explicit dates, so the customer date strip, slot availability and `/showtimes/:id/seats` agree without synthesised clock shifts. Day 0 keeps its declared `seatInventory.json` records; later days are seeded deterministically from `occupancyPercent`.

Inspector note (T-27): `grossRevenue`/`foodAndBeverageYield` are optional — the Session Inspector derives F&B at ~16.2% of gross and booked seats from `hall.capacity × occupancyPercent` when absent. A session-level `cleaningBufferMinutes` overrides the scheduler's global turnaround for collision detection (`findCollisions`); `vipPodReserve` is display-only inventory metadata.

Scheduler editing note: price/buffer/pod edits, cancellations, `ScheduleShowtimeModal` reschedules and Gantt drag-moves are held as date-scoped overrides (`<date>:<sessionId>`) in `AdminShowtimesPage` state until the Week-5 showtime API lands. A drag writes `startTime`/`endTime` (runtime preserved) plus the target `hallId`; positions resolve to whole minutes and snap to the nearest legal slot so a move can never leave a buffer near-miss (e.g. 29m against a 30m buffer), keeping collisions and KPIs accurate.

## src/data/dashboard.json — Dashboard

`Dashboard` below is the **service return shape** of `cinemaService.getDashboardMetrics()`. The raw file stores only `availableDates`, `systemStatus`, `kpis`, `turnoverAlert`, `showtimesOccupancy`, and `snapshotsByDate` — `date` and `hallFilters` are added by the service.

```ts
interface Dashboard {
  date: string; // derived; absent from the raw file
  availableDates: { date: string; label: string }[];
  hallFilters: { // derived from halls.json
    id: string;
    hallKey: string;
    label: string;
    totalSeats: number;
  }[];
  systemStatus: {
    online: boolean;
    node: string;
    activeHalls: number;
    mode: string;
    date: string;
  };
  kpis: {
    totalBookings: { value: number; deltaPercent: number; subtext: string };
    confirmedSales: {
      value: number;
      currency: string;
      deltaAmount: number;
      subtext: string;
    };
    occupancyRate: { ratePercent: number; capacity: number; peakTime: string };
  };
  turnoverAlert: {
    movieId: string;
    movieTitle: string;
    hall: string;
    status: string;
    subtext: string;
    countdownText: string;
    turnstileFlow: {
      gateHealthPercent: number;
      totalEntries: number;
      flowDistribution: number[];
      buckets: { label: string; entries: number }[];
    };
  };
  showtimesOccupancy: {
    id: string;
    movieId: string;
    movieTitle: string;
    format: string;
    posterUrl: string;
    hallId: string;
    hall: string;
    hallName?: string;
    time: string;
    price: number;
    status: string;
    occupancy: { booked: number; total: number; percentage: number };
  }[];
  /** Raw-file only: per-day overrides keyed `YYYY-MM-DD`. */
  snapshotsByDate?: Record<
    string,
    {
      kpis: Dashboard["kpis"];
      turnoverAlert: Dashboard["turnoverAlert"];
      showtimesOccupancy: Dashboard["showtimesOccupancy"];
    }
  >;
}
```

Note: `dashboard.json` stores `snapshotsByDate` keyed by `YYYY-MM-DD` (`2026-10-25`, `2026-10-26`), each holding `kpis` + `turnoverAlert` + `showtimesOccupancy`. `cinemaService.getDashboardMetrics({ date })` resolves the matching snapshot, computes live occupancy from `seatInventory.json` + session orders, and enriches `hallFilters`, `activeHalls`, and `posterUrl` from `halls.json` and `movies.json`. Keys in the raw file today: `availableDates`, `systemStatus`, `kpis`, `turnoverAlert`, `showtimesOccupancy`, `snapshotsByDate`.

## src/data/seatInventory.json — Record<string, ShowtimeSeatInventory>

```ts
interface ShowtimeSeatInventory {
  movieId: string;
  movieTitle: string;
  hallId: string;
  date: string;
  time: string;
  soldSeats: string[];
  heldSeats: string[];
  blockedSeats: string[];
}
```
Note: Seat availability is scoped per `showtimeId` (which links `movieId` + `hallId` + `date` + `time`), never shared globally across movies in the same hall. Initialized with `bookings.json` at startup and mutated in memory by `holdSeats()` and `createBooking()`.

## cinemaService methods

`USE_MOCK_API = import.meta.env.VITE_USE_MOCK_API !== "false"` — mock by default; only literal `"false"` calls REST. Sole export is `cinemaService`. Mock promises resolve after 150 ms; REST uses `apiClient` (`VITE_API_BASE_URL`, Bearer `cinelux_token`).

| Method (exact params)                        | Return                                                                                           | Mock behavior                                                                                             | REST endpoint                                       |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `getUsers()`                                 | `Promise<User[]>`                                                                                | users.json plus registered users (localStorage), passwords included                                       | `GET /users`                                        |
| `login({ email, password })`                 | `Promise<{ user: User without password; token: string }>`                                        | email case-insensitive; checks users.json + registered users; rejects Invalid email or password           | `POST /auth/login`                                  |
| `register({ name, email, password, phone })` | `Promise<{ user: User without password; token: string }>`                                        | requires name/email/password, rejects duplicate email, role customer, cinePassBalance 25, persisted in `cinelux_registered_users` | `POST /auth/register`                               |
| `getMovies({ status, search } = {})`         | `Promise<Movie[]>`                                                                               | filters status unless ALL and title/genre contains search                                                 | `GET /movies` with params                           |
| `getMovieById(id)`                           | `Promise<Movie \| null>`                                                                         | returns match or null                                                                                     | `GET /movies/:id`                                   |
| `getMovieShowtimes(movieId, { date } = {})`  | `Promise<{ movieId, date, dates: { date, showCount }[], halls: { hallId, hallName, tag, name, code, features, specs, curvedScreenLabel, capacity, sessions: { id, startTime, endTime, price, occupancyPercent, capacity, availableSeats }[] }[] }>` | rolling 7-day horizon derived from `showtimes.json` (published day keeps its real session ids/inventory); horizon days get date-scoped ids suffixed `_YYYYMMDD`, clock shifts and seeded seat inventory so cards and seat maps agree | `GET /movies/:id/showtimes` with params |
| `getDashboardMetrics({ date } = {})`         | `Promise<Dashboard>`                                                                             | resolves snapshot from dashboard.json snapshotsByDate[date], enriches hallFilters/activeHalls from halls.json & posterUrl from movies.json | `GET /admin/dashboard/metrics`                      |
| `getHalls()`                                 | `Promise<Hall[]>`                                                                                | cloned halls.json                                                                                         | `GET /admin/auditoriums`                            |
| `updateHallLayout(hallId, layoutPayload)`    | `Promise<Hall>`                                                                                  | merges hall into the in-memory `halls.json` store (so `getHalls()` reflects the save for the session) and builds a new object if missing | `PUT /admin/auditoriums/:hallId/layout`             |
| `getShowtimes({ date } = {})`                | `Promise<ShowtimeDay>`                                                                           | resolves `showtimes.json` `days[]` by date (published day when omitted); unscheduled dates return empty auditorium shells | `GET /admin/showtimes`                              |
| `getShowtimeWeek({ date } = {})`             | `Promise<{ weekStart, timelineWindow, days: ShowtimeDay[] }>`                                     | Monday–Sunday window around the requested/published date for `WeeklyGrid`                                  | `GET /admin/showtimes/week`                         |
| `createShowtime(payload)`                    | `Promise<{ id: string } & typeof payload>`                                                       | returns id sess_timestamp plus payload                                                                    | `POST /admin/showtimes`                             |
| `getSeatMap(showtimeId)`                     | `Promise<SeatMap>`                                                                               | builds SeatMap from halls.json matrix + explicit sold/held/blocked sets in seatInventory.json (+ bookings.json); falls back to seats.json for st_1024_01 | `GET /showtimes/:showtimeId/seats`                  |
| `holdSeats(showtimeId, seatIds)`             | `Promise<{ holdCode: string; showtimeId: string; seatIds: string[]; expiresInSeconds: number }>` | rejects if any seat is sold/blocked; adds seatIds to in-memory heldSeats for showtimeId; returns #HLD-84920 and 300s | `POST /showtimes/:showtimeId/hold` body { seatIds } |
| `releaseSeats(showtimeId, seatIds)`          | `Promise<{ showtimeId: string; seatIds: string[]; released: boolean }>`                          | removes seatIds from in-memory heldSeats for showtimeId                                                  | `POST /showtimes/:showtimeId/release` body { seatIds } |
| `getBookings(params = {})` | `Promise<Booking[]>` | bookings.json plus persisted user orders (`cinelux_user_orders`); `accountId`/`accountEmail` scope the list to one customer with case-insensitive email fallback on `accountEmail`/`customer.email`; also supports status/date/search filters | `GET /bookings` with params |
| `createBooking(payload)` | `Promise<Booking>` | generates orderId, ticketCode, source POS-WEB-01, status CONFIRMED; stamps `accountId`/`accountEmail` from the payload and persists account-owned orders; moves seats from heldSeats to soldSeats in showtimeId inventory & updates dashboard KPIs | `POST /bookings` |
| `checkInBooking(orderId, turnstile)` | `Promise<Booking>` | marks booking CHECKED_IN with gateValidation timestamp and turnstile | `POST /admin/bookings/:orderId/verify-qr` |
| `refundBooking(orderId, reason)` | `Promise<Booking>` | marks booking REFUNDED and frees seats from soldSeats/heldSeats | `POST /admin/bookings/:orderId/refund` |
| `releaseBookingHold(orderId)` | `Promise<Booking>` | releases HELD booking seats from heldSeats and marks order released | `POST /admin/bookings/:orderId/release` |

Customer ownership rules:
- `MyTicketsPage` (`/my-tickets`) and `CheckoutPage` (`/checkout`) require a signed-in account; each renders `<Navigate to="/login" state={{ from: location }} replace />` when `useAuth().isAuthenticated` is false.
- `MyTicketsPage` and the `CustomerNavbar` ticket badge call `getBookings({ accountId: user.id, accountEmail: user.email })` and then keep only rows owned by that account — never the full mock ledger.
- `CheckoutPage` sends `accountId` + `accountEmail` in the `createBooking` payload so the confirmed order belongs to the purchaser even when the QR delivery email differs.
- Demo customer accounts (`usr_customer_01`, `usr_customer_02`) own seeded bookings in `bookings.json`; all other seeded rows stay unowned (admin ledger only).
