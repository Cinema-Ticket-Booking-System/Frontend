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

```ts
interface Movie {
  id: string;
  title: string;
  slug: string;
  posterUrl: string;
  durationMinutes: number;
  director: string;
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
  source: string;
  status: string;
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
}
```

## src/data/showtimes.json — ShowtimeDay

```ts
interface Session {
  id: string;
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
  timelineWindow: { startHour: number; endHour: number; stepMinutes: number };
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
```

## src/data/dashboard.json — Dashboard

```ts
interface Dashboard {
  date: string;
  availableDates: { date: string; label: string }[];
  hallFilters: {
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
}
```
Note: `dashboard.json` also stores `snapshotsByDate` keyed by `YYYY-MM-DD` (`2026-10-25`, `2026-10-26`); `cinemaService.getDashboardMetrics({ date })` resolves the matching snapshot, computes live occupancy from `seatInventory.json` + session orders, and enriches `hallFilters`, `activeHalls`, and `posterUrl` from `halls.json` and `movies.json`.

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
| `getDashboardMetrics({ date } = {})`         | `Promise<Dashboard>`                                                                             | resolves snapshot from dashboard.json snapshotsByDate[date], enriches hallFilters/activeHalls from halls.json & posterUrl from movies.json | `GET /admin/dashboard/metrics`                      |
| `getHalls()`                                 | `Promise<Hall[]>`                                                                                | cloned halls.json                                                                                         | `GET /admin/auditoriums`                            |
| `updateHallLayout(hallId, layoutPayload)`    | `Promise<Hall>`                                                                                  | merges hall or builds new object; not persisted                                                           | `PUT /admin/auditoriums/:hallId/layout`             |
| `getShowtimes({ date } = {})`                | `Promise<ShowtimeDay>`                                                                           | showtimes.json with date override                                                                         | `GET /admin/showtimes`                              |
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
