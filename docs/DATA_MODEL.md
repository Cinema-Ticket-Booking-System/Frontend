# CineLux Data Model & ERD

This document is the single reference for the mock data contract behind `cinemaService`.
It explains which records are **stored** in `src/data/*.json` and which values are **derived**
at read time so the same screening, seat and price can never disagree between screens.

- **Canonical files:**
  - [`src/data/movies.json`](../src/data/movies.json) — theatrical catalog
  - [`src/data/halls.json`](../src/data/halls.json) — auditorium matrix + tier pricing
  - [`src/data/showtimes.json`](../src/data/showtimes.json) — 7-day screening schedule
  - [`src/data/bookings.json`](../src/data/bookings.json) — order facts
  - [`src/data/users.json`](../src/data/users.json) — demo accounts
- **Derived at runtime:** auditorium seat counts, max gross, utilisation, seat maps, seat
  inventory, session occupancy/status/gross, booking display fields, pricing breakdowns,
  dashboard KPIs, availability labels and the turnover alert.
- **ERD formats:** Mermaid below, and [`docs/schema/cinelux.dbml`](./schema/cinelux.dbml)
  for dbdiagram.io / DBeaver import.

## Diagram

```mermaid
erDiagram
    USER ||--o{ BOOKING : owns
    MOVIE ||--o{ SHOWTIME : scheduled_as
    HALL ||--o{ SHOWTIME : hosts
    HALL ||--o{ HALL_SEAT : defines
    SHOWTIME ||--|| SEAT_INVENTORY : has
    SHOWTIME ||--o{ BOOKING : sold_for
    BOOKING ||--|{ BOOKING_SEAT : contains
    SEAT_INVENTORY ||--o{ INVENTORY_SEAT : tracks
    SEAT_INVENTORY }o--|| HALL_SEAT : references

    USER {
        string id PK
        string name
        string email UK
        string password
        string role "customer | scanner | admin"
        string phone
        string avatarUrl
        number cinePassBalance
        string assignedGate
        string title
        string badge
        string token
    }

    MOVIE {
        string id PK
        string title
        string slug UK
        string posterUrl
        number durationMinutes "nullable for unreleased"
        string director
        string_array cast
        string rating
        number rottenTomatoesScore "nullable"
        string_array genres
        string_array formats
        string status "NOW_SHOWING | COMING_SOON | ARCHIVED"
        date releaseDate
        string synopsis
        string trailerUrl "nullable"
        string distributor
        number revenueSplitPercent "nullable"
        string dcpStatus
        number runWeeks
    }

    HALL {
        string id PK
        string name
        string code UK
        string tag "IMAX Laser | VIP Lux | Standard"
        string status
        string_array features
        string curvedScreenLabel
        object specs "spacing | aisle | incline"
        object pricingTiers "TIER -> {label, price}"
        object matrix "rows[] | columns | aisleAfterColumn"
        object_array seats "optional per-seat overrides"
    }

    HALL_SEAT {
        string id PK "row + column, e.g. G7"
        string row
        number column
        string tier "STANDARD | SWEET_SPOT | VIP_RECLINER | ADA_ACCESSIBLE"
        number price
        string status "AVAILABLE | BLOCKED"
        boolean accessible
    }

    SHOWTIME {
        string id PK
        date date
        string hallId FK
        string movieId FK
        string startTime "HH:mm"
        string endTime "HH:mm"
        number basePrice
        number cleaningBufferMinutes "optional"
        number vipPodReserve "optional"
    }

    SEAT_INVENTORY {
        string showtimeId PK
        string hallId FK
        string_array soldSeats "derived + booking overlay"
        string_array heldSeats "derived + booking overlay"
        string_array blockedSeats "derived"
    }

    INVENTORY_SEAT {
        string seatId FK
        string status "AVAILABLE | HELD | SOLD | BLOCKED"
    }

    BOOKING {
        string orderId PK
        string ticketCode UK
        string holdCode
        string showtimeId FK
        string_array seats "denormalised seat ids"
        string status "CONFIRMED | HELD | CHECKED_IN | REFUNDED"
        string source
        string accountId FK "nullable"
        string accountEmail "nullable"
        object customer "name | email | phone"
        object payment "method | transactionId | gateway"
        object gateValidation "validated | timestamp | turnstile | checkedInSeats | seatValidations"
        string_array refundedSeats "per-seat refunds"
        object seatRefunds "seatId -> timestamp | reason | amount"
        string refundReason "nullable"
        number holdExpiresInSeconds "nullable"
    }

    BOOKING_SEAT {
        string orderId FK
        string seatId FK
        string tier "derived from hall layout"
        number price "derived from session base price"
    }
```

> `HALL_SEAT`, `SEAT_INVENTORY`, `INVENTORY_SEAT`, `BOOKING_SEAT` and all pricing/KPI values
> are **not stored** in JSON. They are produced by `src/utils/hallLayout.js` and
> `src/services/cinemaService.js` to keep a single source of truth.

## Stored vs derived

| Value | Stored in | Derived by | Why |
| --- | --- | --- | --- |
| Auditorium rows/columns | `halls.json.matrix` | `hallCapacity()`, `buildSeats()` | Seat count must equal the editable layout. |
| Tier band per row | `halls.json.pricingTiers` | `resolveRowTier()` | Seat map, editor and max-gross share one rule. |
| `totalSeats`, `bookableSeats`, `calculatedMaxGross`, `utilization` | — | `enrichHall()` | Previously drifted from `matrix` (140/64/210 vs 128/48/96). |
| Session movie title, hall label/tag, capacity | — | `decorateSession()` | Removes duplicated strings from every session. |
| Session occupancy, status, gross, availability | — | `sessionOccupancy()` | Occupancy is computed from the actual seat map. |
| Sold/held/blocked seat lists | — | `createSeededInventory()` + booking overlay | Removes the stale `seatInventory.json` fixture. |
| Booking movie, hall, date, time, format | — | `hydrateBooking()` | Booking rows only keep order facts. |
| Booking total/tax/fees | — | `calculateOrderTotals()` | FIX-02 parity between seat selection, checkout and tickets. |
| Booking seat tier/price | — | `buildSeats()` + session `basePrice` | One price source for QR passes and ledgers. |
| Dashboard KPIs, turnover alert, occupancy rows | — | `buildDashboardMetrics()` | Dashboard date now follows the published schedule instead of stale Oct dates. |
| Weekly grid columns | `showtimes.json.days` | `getShowtimeWeek()` | Rolling 7-day window, each column reads its own date. |
| Movie hall footprint / screenings-per-week / gross | — | `enrichMovie()` | Derived from the same schedule the scheduler edits. |

## Derivation rules

### 1. Seat layout and tiers

```text
capacity        = matrix.rows.length * matrix.columns
ADA row         = first row, first and last column (when ADA_ACCESSIBLE tier exists)
standard rows   = first 25% of rows
sweet-spot rows = middle rows (when SWEET_SPOT exists)
premium rows    = last 25% of rows (when VIP_RECLINER exists)
```

`resolveRowTier()` in [`src/utils/hallLayout.js`](../src/utils/hallLayout.js) is consumed by:

- `cinemaService.getSeatMap()`
- `cinemaService.getHalls()` / max-gross totals
- `AdminAuditoriumsPage` seat editor (`rowBands`, bulk tier assignment)

### 2. Session pricing

Seat prices scale from the session `basePrice` (matinee vs prime), not from a static table:

| Hall tiers | STANDARD | SWEET_SPOT | VIP_RECLINER | ADA_ACCESSIBLE |
| --- | --- | --- | --- | --- |
| Standard + VIP | `basePrice - 1.5` | `basePrice` | `max(hall VIP, basePrice + 2)` | standard price |
| VIP only | — | — | `basePrice` | — |
| Standard only | `basePrice` | — | — | `basePrice` |

### 3. Seat inventory

`soldSeats` are generated deterministically for every published session:

```text
target%   = demandCurve(startTime) + jitter(hash(sessionId))
soldSeats = first round(capacity * target% / 100) seats of a seeded shuffle
```

Then `bookings.json` is overlaid:

- `CONFIRMED` / `CHECKED_IN` → seats become `SOLD`
- `HELD` → seats become `HELD`
- `REFUNDED` / `CANCELLED` → seats return to the pool

`occupancy = (sold + held + blocked) / capacity`. No screen computes occupancy from a
stored percentage any more.

### 4. Booking hydration

`bookings.json` stores only order facts. `hydrateBooking()` adds:

```text
movieId, movieTitle, posterUrl, rating, durationMinutes
hallId, hall, hallName, format
date, showtime, endTime
seatDetails[]  (tier, price, row, column, accessible)
pricingBreakdown (subtotal, imaxSurcharge, serviceFee, tax, total)
```

This is why a newly confirmed order immediately shows the correct date/time/hall/pass on
`/my-tickets` and in the admin ledger.

### 5. Dashboard

`getDashboardMetrics({ date })` builds a day from `showtimes.json` + `halls.json`:

- `availableDates` — every published date (`Today, Dec 5`, `Sun, Dec 6`, …)
- `hallFilters` — `Hall 1 — IMAX Grand Theater`, …
- `showtimesOccupancy` — one row per session with derived occupancy/status
- `kpis` — booked seats, gross, average yield, weighted occupancy, peak session
- `turnoverAlert` — the next session by clock time, with gate buckets from check-ins

No pre-baked `dashboard.json` snapshot exists, so the dashboard can never show an
October date beside a December schedule.

## API ↔ entity mapping

| Endpoint | Entities |
| --- | --- |
| `POST /auth/login` · `/register` | `USER` |
| `GET /movies` · `/movies/:id` | `MOVIE` (+ derived hall footprint) |
| `GET /movies/:id/showtimes` | `MOVIE` + `SHOWTIME` + `HALL` + `SEAT_INVENTORY` |
| `GET /admin/dashboard/metrics` | derived `DASHBOARD` from all entities |
| `GET /admin/auditoriums` · `PUT /:id/layout` | `HALL` + `HALL_SEAT` |
| `GET /admin/showtimes` · `/week` · `POST` · `PUT` · `DELETE` | `SHOWTIME` |
| `GET /showtimes/:id/seats` | `HALL_SEAT` + `SEAT_INVENTORY` |
| `POST /showtimes/:id/hold` · `/release` | `SEAT_INVENTORY` |
| `POST /bookings` · `GET /my-tickets` | `BOOKING` + `BOOKING_SEAT` |
| `GET /admin/bookings` · `verify-qr` · `refund` | `BOOKING` + gate/payment fields |

## Validation checklist

- [x] Every booking `showtimeId` resolves to a published session.
- [x] Every booking date exists in the 7-day schedule window.
- [x] Every seat id exists in its hall matrix.
- [x] Seat selection, checkout and ticket totals share `calculateOrderTotals()`.
- [x] Auditorium capacity equals `matrix.rows × matrix.columns` everywhere.
- [x] Customer date strip, scheduler day and weekly grid use the same published dates.
- [x] Dashboard date filter lists exactly the published dates.
- [x] Catalogue/session cards derive seat availability from the seat map, not a stored %.
