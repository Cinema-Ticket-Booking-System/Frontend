# CineLux Repo Map

⚠ = shared contract: check all importers, props and mock/API schema before editing

## Pages / Screens

- `src/App.jsx` — Route table: `/login`, customer routes (`MovieCatalogPage` at `/`, `/movies`, `/now-showing`, `/coming-soon`), `MovieDetailsPage` at `/movies/:id`, protected `/admin/*`, `/dev/seat-grid`, `/dev/movie-cards`, 404 redirect; default export `App`.
- `src/pages/auth/LoginPage.jsx` — Sign-in/register tabs, 3 demo role shortcuts, role-to-route redirect; uses `useAuth().login/register`; no props.
- `src/pages/admin/AdminDashboardPage.jsx` — Sales & Occupancy Dashboard (`/admin/dashboard`); 3 KPI cards (`FIX-03`), turnover alert + turnstile flow chart, status/hall filters from `cinemaService`, sortable occupancy table; reuses `PosterThumbnail`.
- `src/pages/admin/AdminMoviesPage.jsx` — Movie Catalog Management (`/admin/movies`); 4 KPI cards, search/filters, table/grid toggle, CRUD + bulk import modals, 3 bottom telemetry widgets (DCP, Genre, Terms).
- `src/pages/admin/AdminAuditoriumsPage.jsx` — Auditoriums & Seating Configuration (`/admin/auditoriums`); 3 selectable hall cards plus an editable SeatGrid (`mode="editor"`) with Excel-style cell selection (click, drag marquee, Shift-range, Ctrl/Cmd toggle), bulk tier + Active/Maintenance assignment, matrix rows/columns/aisle steppers, editable tier pricing, live bookable/max-gross, 50–150% zoom + reset, Grid Snapped guides, and `updateHallLayout` save. Editor seats are built from `halls.json` matrix/pricingTiers with per-seat overrides (trailing rows default to the premium tier, ADA positions on row A ends).
- `src/pages/admin/AdminBookingsPage.jsx` — Bookings & Orders Ledger (`/admin/bookings`); 4 KPI cards, stacked search/filter toolbar (search + date select + order count, status pills on their own row), filterable orders table with pagination & CSV export, Manual Box Office Sale & Refund modals, and a Live Ticket Inspector that stays closed (full-width table) until an order row is selected and can be dismissed with its close button (`FIX-04`).
- `src/pages/admin/AdminShowtimesPage.jsx` — Showtime Master Scheduler (`/admin/showtimes`, `T-26`/`T-27`/`FIX-05`); prev/next/Today date navigator, Timeline Gantt / Weekly Grid / List Table tabs inside a `SplitInspectorLayout`, horizontal 10:00–00:00 Gantt (`GanttTimeline`), weekly hall matrix where each column reads that date's own `getShowtimeWeek()` day (`WeeklyGrid`), sortable session ledger with hall/status/search filters (`SessionListTable`), right-hand `SessionInspector` (hidden until a session is selected; occupancy/revenue tiles, editable base price, VIP pod + cleaning buffer toggles, cancel/restore, seat-map and reschedule actions), collision engine with per-session buffers + 30m turnaround toggle, and a collision-aware `ScheduleShowtimeModal` that calls `cinemaService.createShowtime()` for new sessions or patches a session in place when rescheduling. Weekly-grid chips select a session (switching the scheduler date when needed) and Gantt slots can be dragged to a new time or hall, both stored as date-scoped session overrides.
- `src/pages/customer/SeatGridPreview.jsx` — Dev demo of SeatGrid with booking/editor toggle and live totals; loads a real scheduled seat map via `getShowtimes()` → `getSeatMap()`; no props; route `/dev/seat-grid`.
- `src/pages/customer/MovieCardPreview.jsx` — Dev demo of the base `MovieCard` grid fed by live `getMovies()` + `getShowtimes()` slots and `PageContainer`/`PageHeader`; no props; route `/dev/movie-cards`.
- `src/pages/customer/MovieCatalogPage.jsx` — Movie Catalog / Discovery (`/`, `/movies`, `/now-showing`, `/coming-soon`); prop `lockTab` (`NOW_SHOWING`/`COMING_SOON`). Navigation (Now Showing / Coming Soon) and search live only in `CustomerNavbar`; the page consumes `?search=`, shows a removable search chip plus catalog-wide genre pills (per-tab match counts, zero-match pills disabled) and format/rating selects with unavailable options disabled, a featured hero from the top-rated title with today's sessions, and a `MovieCard` grid fed by `getMovies()` + `getShowtimes()` seat availability.
- `src/pages/customer/SeatSelectionPage.jsx` — Customer Seat Selection (`/showtimes/:id/seats`); integrates `SeatGrid` (`mode="booking"`), `calculateOrderTotals()`, and `holdSeats`→`/checkout`.
- `src/pages/customer/MovieDetailsPage.jsx` — Movie Details & Showtimes (`/movies/:id`); breadcrumb, split hero (`MovieDetailsHero`), trailer modal, rolling 7-day date strip + format filter + grouped auditorium cards (`ShowtimeMatrix`), policy accordion, floating selection bar that links to `/showtimes/:id/seats`; loads `getMovieById()` + `getMovieShowtimes()`; coming-soon titles show a release-day notice.
- `src/pages/customer/CheckoutPage.jsx` — Checkout & Simulated Payment (`/checkout`); 4-step progress header, live 5-min hold timer bar, delivery form, Card/Wallet/CinePass mock payment, sticky order summary with `calculateOrderTotals()` (`FIX-02`), `createBooking`→`/my-tickets`.
- `src/pages/customer/MyTicketsPage.jsx` — My Tickets & Digital QR Pass (`/my-tickets`); upcoming/past tabs, perforated boarding passes with `qrcode.react`, gate status badges, Wallet `.pkpass.json` & QR PNG download, receipt modal, and self-service cancel/refund.
- `src/pages/Placeholder.jsx` — Stub screen showing task title and owner; props `title`, `owner`.
- `src/layouts/CustomerLayout.jsx` — Public customer shell (`CustomerNavbar` + `main#customer-main` + `CustomerFooter`, skip link); no props.
- `src/layouts/AdminLayout.jsx` — Persistent admin shell (`AdminSidebar` + `AdminTopbar`), `localStorage` collapse state, search `Outlet` context; no props.
- `src/layouts/AuthLayout.jsx` — Bare full-screen dark wrapper with `Outlet`; no props.

## Reusable Components

- `src/components/seats/SeatGrid.jsx` — ⚠ 2D seat matrix engine; props `seats`, `matrix`, `pricingTiers`, `rowBands`, `mode` (`booking|editor`), `selectedSeatIds`, `onSeatClick`, `onSeatMouseDown`, `onSeatMouseEnter`, `screenLabel`, `showScreen`, `showRowLabels`, `showTierLegend`, `showStateLegend`, `className`. `editor` mode honors `selectedSeatIds` for multi-node selection (T-24/T-25), keeps every position interactive so maintenance cells stay editable, and exposes mouse-down/enter hooks used for drag range selection.
- `src/components/seats/seatStates.js` — ⚠ State and tier design tokens; exports `SEAT_STATES`, `SEAT_STATE_META`, `DEFAULT_ROW_BANDS`, `TIER_CHIP_STYLES`, `DEFAULT_TIER_CHIP`, `SEAT_TIER_BORDER`, `DEFAULT_SEAT_TIER_BORDER`.
- `src/components/customer/*` — T-21 customer shell & discovery primitives: `CustomerNavbar` (search, My Tickets badge, profile menu, mobile drawer), `CustomerFooter`, `PageContainer`/`PageHeader`/`SectionHeading`, base `MovieCard`, barrel in `index.js`.
- `src/components/customer/movieDetails/*` — T-23 details primitives: `MovieDetailsHero` (poster, meta chips, rating, synopsis, genres, credits, specs), `ShowtimeMatrix` (date strip, availability legend, format pills, hall cards/slots), `TrailerModal`, `PolicyAccordion`, `SelectionBar`, `movieDetailsUtils` (date/price/availability helpers).
- `src/components/admin/AdminSidebar.jsx` — Collapsible `OPERATIONS CORE` sidebar + mobile drawer + `CineLink v3.4 SECURE` badge; props `collapsed`, `mobileOpen`, `onCloseMobile`.
- `src/components/admin/AdminTopbar.jsx` — Sticky admin header with sidebar toggle, breadcrumb, quick search, `LIVE OPERATIONS ACTIVE` pill, alerts, and `useAuth()` profile menu.
- `src/components/admin/adminNav.js` — Shared `ADMIN_NAV` routes, icons, and search keywords for `/admin/*`.
- `src/components/admin/KpiCard.jsx` — Shared metric KPI card with `whitespace-nowrap` tabular value, delta pill, bounded progress bar (`FIX-03`), and loading skeleton.
- `src/components/admin/StatusBadge.jsx` — Auto-mapped high-contrast status pill (`confirmed`, `held`, `checked_in`, `refunded`, `now_showing`, `sold_out`, etc.) with optional dot/pulse/icon.
- `src/components/admin/SearchFilterBar.jsx` — Unified search input with clear button, quick filter pills with counts, optional select dropdowns, and right action slot; renders a stacked layout (search + selects/actions row, then a full-width pill row) so status chips never wrap awkwardly against the search field.
- `src/components/admin/SplitInspectorLayout.jsx` — Responsive two-column layout with fluid main left workspace and sticky `~360px` right inspector aside.
- `src/components/admin/index.js` — Barrel re-exports for admin shell and UI primitives.
- `src/components/admin/movies/*` — `MovieFormModal`, `MovieActionModals` (`DeleteMovieModal`, `MovieDetailModal`, `BulkImportModal`), `MovieTelemetryWidgets`, `PosterThumbnail`, `movieCatalogUtils` for `AdminMoviesPage`.
- `src/components/admin/bookings/*` — `LiveTicketInspector` (`qrcode.react`, `FIX-04` clean bottom summary, PNG card export), `MiniTicketPrintModal` (58mm/80mm B&W laser/thermal stub), `BookingActionModals` (`ManualSaleModal`, `RefundConfirmModal`), `bookingUtils` for `AdminBookingsPage`.
- `src/components/admin/showtimes/*` — `GanttTimeline` (horizontal hour ruler, sticky hall identity column, live per-second "now" playhead + hover time cursor, CapCut-style drag-to-reschedule with 1-minute precision that snaps to legal buffer boundaries and supports cross-hall drops, per-session turnaround strips + legend), `WeeklyGrid` (rolling 7-day × hall matrix rendered from each date's own `weekHalls` schedule with inspectable session chips), `SessionListTable` (sortable ledger with occupancy/gross/status), `SessionInspector` (poster header, seats/occupancy/gross/F&B tiles, editable base price, VIP pod & cleaning buffer switches, seat-map/reschedule/cancel deck), `ScheduleShowtimeModal` (movie/hall/date/start/price/buffer with 1-minute start picker, buffer-aware collision & operating-window validation, plus `mode="reschedule"` prefill), `showtimeUtils` (clock math, geometry %, collision detection, per-session buffer lookup, date labels, session status props) for `AdminShowtimesPage`.
- `src/components/common/ProtectedRoute.jsx` — RBAC route guard; props `allowedRoles`, `currentRole`; redirects to `/login` with `state.from`.
- `src/context/AuthContext.jsx` — Session provider; exports `AuthProvider`; context value `user`, `token`, `role`, `isAuthenticated`, `remembered`, `login`, `register`, `logout`; storage keys `cinelux_token` and `cinelux_user`.
- `src/context/useAuth.js` — Auth context and hook; exports `AuthContext`, `useAuth`; throws outside `AuthProvider`.
- `src/assets/auth/*.svg` — Nine login icons used by `LoginPage` (brand-clapper, at-icon, lock-icon, eye-icon, arrow-right, shield-lock, role-applied, footer-shield, masks-badge).

## Services / API

- `src/services/apiClient.js` — ⚠ Axios instance; default export with baseURL `VITE_API_BASE_URL` and Bearer token from `cinelux_token` localStorage/sessionStorage.
- `src/services/cinemaService.js` — ⚠ Single mock/live service object toggled by `VITE_USE_MOCK_API`; exports `cinemaService` with `getUsers`, `login`, `register`, `getMovies`, `getMovieById`, `createMovie`, `updateMovie`, `deleteMovie`, `importMovies`, `getMovieShowtimes`, `getDashboardMetrics`, `getHalls`, `updateHallLayout`, `getShowtimes`, `getShowtimeWeek`, `createShowtime`, `updateShowtime`, `deleteShowtime`, `getSeatMap`, `holdSeats`, `releaseSeats`, `getBookings`, `createBooking`, `checkInBooking`, `refundBooking`, `releaseBookingHold`. Derives capacity/occupancy/inventory/pricing/dashboard so JSON stores facts only.
- `src/utils/hallLayout.js` — ⚠ Shared seat-layout contract: `makeRows`, `resolveRowTier`, `buildSeats`, `hallCapacity`, `computeHallTotals`; consumed by `cinemaService` and `AdminAuditoriumsPage` so the seat map, editor and max-gross use identical tier bands/ADA positions.
- `src/utils/pricingCalculator.js` — ⚠ Shared pricing contract for seats/checkout; exports `calculateOrderTotals(seats, options)` returning `ticketCount`, `subtotal`, `imaxSurcharge`, `serviceFee`, `tax`, `total`; defaults surcharge 1.00, service fee 0.20, tax 8.25%.
- `src/utils/youtube.js` — Shared trailer-link helpers: `youtubeVideoId`, `isYouTubeTrailerUrl`, `youtubeEmbedUrl` (youtube-nocookie embed), `youtubeSearchUrl`; consumed by `TrailerModal` and the admin `MovieFormModal` trailer import field.

## Mock Data

> Contract details + ERD: [`docs/DATA_MODEL.md`](../DATA_MODEL.md), [`docs/ai/contracts.md`](./contracts.md), [`docs/schema/cinelux.dbml`](../schema/cinelux.dbml).

- `src/data/movies.json` — ⚠ Array (15 titles: 4 `NOW_SHOWING`, 11 `COMING_SOON`); catalog facts `id`, `title`, `slug`, `posterUrl`, `durationMinutes|null`, `director`, `cast?`, `trailerUrl?`, `rating`, `rottenTomatoesScore|null`, `genres`, `formats`, `status`, `releaseDate`, `synopsis`, `distributor`, `revenueSplitPercent|null`, `dcpStatus`, `runWeeks`. Hall footprint/gross/occupancy are **derived** by `getMovies()`.
- `src/data/bookings.json` — ⚠ Array of order facts: `orderId`, `holdCode`, `ticketCode`, `showtimeId`, `seats[]`, `status`, `source`, `accountId?`, `accountEmail?`, `customer`, `payment`, `gateValidation`, `refundReason?`, `holdExpiresInSeconds?`. Screening metadata, seat tiers and `pricingBreakdown` are hydrated from the schedule/halls.
- `src/data/users.json` — ⚠ Array of demo accounts; `id`, `name`, `email`, `password`, `role` (`customer|scanner|admin`), `phone`, `avatarUrl`, `cinePassBalance`, `assignedGate?`, `title?`, `badge?`, `token`.
- `src/data/halls.json` — ⚠ Array; stored layout `id`, `name`, `code`, `tag`, `status`, `features`, `curvedScreenLabel`, `specs`, `pricingTiers`, `matrix`, optional per-seat `seats[]`. `totalSeats` (rows × columns), `bookableSeats`, `calculatedMaxGross`, `utilization` are derived by `getHalls()`.
- `src/data/showtimes.json` — ⚠ Object; `date`, `timelineWindow{startHour,endHour,stepMinutes}`, `days[]` (rolling 7-day window, oldest first) with `date` + `halls[]{hallId,sessions[]}`; each session stores only `id`, `movieId`, `startTime`, `endTime`, `basePrice` (+ optional `cleaningBufferMinutes`, `vipPodReserve`). Movie titles, hall labels, capacity, occupancy, status and day KPIs are derived.
- `public/posters/*.jpg|webp` — Local theatrical poster artwork referenced by `movies.json` and `SAMPLE_IMPORT_CATALOG` (`dune-part-two.jpg`, `oppenheimer.jpg`, `furiosa.jpg`, `interstellar.jpg`, `spiderman.jpg`, `avengers-doomsday.webp`, …).
- **Removed fixtures:** `seats.json`, `seatInventory.json`, `dashboard.json` — superseded by deterministic seat maps, inventory seeding and derived dashboard telemetry.

## Config / Env

- `.env.example` — ⚠ Mock/live switch; `VITE_USE_MOCK_API=true` (mock unless value is `"false"`), `VITE_API_BASE_URL=http://localhost:8000/api/v1`; plus the Node-only Google Sheets bot keys (`GOOGLE_SPREADSHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY`, optional `GOOGLE_APPLICATION_CREDENTIALS`). Never prefix sheet keys with `VITE_`.
- `scripts/gsheets/*.mjs` — ⚠ Dependency-free Google Sheets bot for the task tracker: `env.mjs` (`.env` parser + credential resolution), `auth.mjs` (service-account JWT → OAuth token), `client.mjs` (Sheets REST v4 values/batchUpdate + A1 helpers), `tracker.mjs` (markdown table parser, sheet header index, cell patching), `cli.mjs` (`ping`/`tabs`/`read`/`set`/`sync`/`pull`). Wired as `npm run sheets:*`; dry-run by default and status downgrades blocked without `--force`. Docs: `docs/ai/gsheets-bot.md`.
- `package.json` — Scripts `dev`, `build`, `lint`, `preview`; React 19, Vite 8, Tailwind 4, React Router 7, axios, lucide-react, qrcode.react.
- `vite.config.js` — Vite plugins `react()` and `tailwindcss()`; no aliases or proxies.
- `index.html` — Vite HTML entry mounting `#root`.
- `src/main.jsx` — Client entry; imports `index.css` and `App`, renders under `StrictMode`.
- `src/index.css` — `@import "tailwindcss"` plus dark tokens (`#0B0E14`, `#111622`, `#F59E0B`) and Inter/JetBrains Mono font vars.
- `src/App.css` — Unused Vite scaffold styles; not imported anywhere.
- `eslint.config.js` — Flat ESLint config with React hooks and refresh plugins.
- `AGENTS.md` — ⚠ Agent rules: conditional Sheet/tracker status sync, Figma mirror (`docs/figma/README.md`) & key `my4V8oncIa4rgg2yYUEXD8`, Self-Update Rule.
- `docs/TASK_TRACKER.md` — Task source mirror: `T-01`–`T-30`, `FIX-01`–`FIX-05`, `API-01`–`API-13`, owners, routes, Figma node IDs.
- `docs/figma/README.md` — Local Figma mirror index (`Cinema-Page` / `my4V8oncIa4rgg2yYUEXD8`) linking all 13 screens (`docs/figma/screens/*.md`) and shared `docs/figma/tokens.json` so agents avoid re-scraping Figma.
- `.figma-refs/` — Local cached Figma screenshots and design reference assets (`seat-map.png`, etc.) stored in-repo for reuse without repeated Figma MCP downloads.
- `docs/AGENT_CONTEXT_BRIEF.md` — One-line pointer to tracker, repo map, contracts, handoffs, lessons.
- `docs/ai/contracts.md` — ⚠ Data shapes plus `cinemaService` signatures and mock toggle behavior.
- `docs/ai/gsheets-bot.md` — Google Sheets service-account setup, `npm run sheets:*` commands, safety rules (dry-run, no status downgrades, masked credentials), and troubleshooting.
- `docs/ai/handoff-protocol.md` — Agent ownership table, handoff templates, Token Discipline.
- `docs/ai/lessons.md` — Capped 30-line ledger for repeated fixes and missing context.
- `.agents/rules/cinelux-codebase-guardrails.md` — Always-on theme, ownership, data, Figma invariants, anti-loop rules.
- `.agents/skills/implement-cine-task/SKILL.md` — Workflow for `T-xx`/`FIX-xx`/`API-xx` implementation and tracker deltas.
- `.agents/skills/wire-rest-endpoint/SKILL.md` — Workflow for mock JSON contract plus `src/services/` wiring behind `VITE_USE_MOCK_API`.
