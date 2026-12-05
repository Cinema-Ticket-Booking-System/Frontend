# CineLux Repo Map

⚠ = shared contract: check all importers, props and mock/API schema before editing

## Pages / Screens

- `src/App.jsx` — Route table: `/login`, customer routes (`MovieCatalogPage` at `/`, `/movies`, `/now-showing`, `/coming-soon`), protected `/admin/*`, `/dev/seat-grid`, `/dev/movie-cards`, 404 redirect; default export `App`; movie details route still renders `Placeholder`.
- `src/pages/auth/LoginPage.jsx` — Sign-in/register tabs, 3 demo role shortcuts, role-to-route redirect; uses `useAuth().login/register`; no props.
- `src/pages/admin/AdminDashboardPage.jsx` — Sales & Occupancy Dashboard (`/admin/dashboard`); 3 KPI cards (`FIX-03`), turnover alert + turnstile flow chart, status/hall filters from `cinemaService`, sortable occupancy table; reuses `PosterThumbnail`.
- `src/pages/admin/AdminMoviesPage.jsx` — Movie Catalog Management (`/admin/movies`); 4 KPI cards, search/filters, table/grid toggle, CRUD + bulk import modals, 3 bottom telemetry widgets (DCP, Genre, Terms).
- `src/pages/admin/AdminBookingsPage.jsx` — Bookings & Orders Ledger (`/admin/bookings`); 4 KPI cards, filterable orders table with pagination & CSV export, Manual Box Office Sale & Refund modals, Live Ticket Inspector (`FIX-04`).
- `src/pages/customer/SeatGridPreview.jsx` — Dev demo of SeatGrid with booking/editor toggle and live totals; no props; route `/dev/seat-grid`.
- `src/pages/customer/MovieCardPreview.jsx` — Dev demo of the base `MovieCard` grid with synthetic showtimes/availability and `PageContainer`/`PageHeader`; no props; route `/dev/movie-cards`.
- `src/pages/customer/MovieCatalogPage.jsx` — Movie Catalog / Discovery (`/`, `/movies`, `/now-showing`, `/coming-soon`); prop `lockTab` (`NOW_SHOWING`/`COMING_SOON`). Navigation (Now Showing / Coming Soon) and search live only in `CustomerNavbar`; the page consumes `?search=`, shows a removable search chip plus catalog-wide genre pills (per-tab match counts, zero-match pills disabled) and format/rating selects with unavailable options disabled, a featured hero from the top-rated title with today's sessions, and a `MovieCard` grid fed by `getMovies()` + `getShowtimes()` seat availability.
- `src/pages/customer/SeatSelectionPage.jsx` — Customer Seat Selection (`/showtimes/:id/seats`); integrates `SeatGrid` (`mode="booking"`), `calculateOrderTotals()`, and `holdSeats`→`/checkout`.
- `src/pages/customer/CheckoutPage.jsx` — Checkout & Simulated Payment (`/checkout`); 4-step progress header, live 5-min hold timer bar, delivery form, Card/Wallet/CinePass mock payment, sticky order summary with `calculateOrderTotals()` (`FIX-02`), `createBooking`→`/my-tickets`.
- `src/pages/customer/MyTicketsPage.jsx` — My Tickets & Digital QR Pass (`/my-tickets`); upcoming/past tabs, perforated boarding passes with `qrcode.react`, gate status badges, Wallet `.pkpass.json` & QR PNG download, receipt modal, and self-service cancel/refund.
- `src/pages/Placeholder.jsx` — Stub screen showing task title and owner; props `title`, `owner`.
- `src/layouts/CustomerLayout.jsx` — Public customer shell (`CustomerNavbar` + `main#customer-main` + `CustomerFooter`, skip link); no props.
- `src/layouts/AdminLayout.jsx` — Persistent admin shell (`AdminSidebar` + `AdminTopbar`), `localStorage` collapse state, search `Outlet` context; no props.
- `src/layouts/AuthLayout.jsx` — Bare full-screen dark wrapper with `Outlet`; no props.

## Reusable Components

- `src/components/seats/SeatGrid.jsx` — ⚠ 2D seat matrix engine; props `seats`, `matrix`, `pricingTiers`, `rowBands`, `mode` (`booking|editor`), `selectedSeatIds`, `onSeatClick`, `screenLabel`, `showScreen`, `showRowLabels`, `showTierLegend`, `showStateLegend`, `className`.
- `src/components/seats/seatStates.js` — ⚠ State and tier design tokens; exports `SEAT_STATES`, `SEAT_STATE_META`, `DEFAULT_ROW_BANDS`, `TIER_CHIP_STYLES`, `DEFAULT_TIER_CHIP`, `SEAT_TIER_BORDER`, `DEFAULT_SEAT_TIER_BORDER`.
- `src/components/customer/*` — T-21 customer shell & discovery primitives: `CustomerNavbar` (search, My Tickets badge, profile menu, mobile drawer), `CustomerFooter`, `PageContainer`/`PageHeader`/`SectionHeading`, base `MovieCard`, barrel in `index.js`.
- `src/components/admin/AdminSidebar.jsx` — Collapsible `OPERATIONS CORE` sidebar + mobile drawer + `CineLink v3.4 SECURE` badge; props `collapsed`, `mobileOpen`, `onCloseMobile`.
- `src/components/admin/AdminTopbar.jsx` — Sticky admin header with sidebar toggle, breadcrumb, quick search, `LIVE OPERATIONS ACTIVE` pill, alerts, and `useAuth()` profile menu.
- `src/components/admin/adminNav.js` — Shared `ADMIN_NAV` routes, icons, and search keywords for `/admin/*`.
- `src/components/admin/KpiCard.jsx` — Shared metric KPI card with `whitespace-nowrap` tabular value, delta pill, bounded progress bar (`FIX-03`), and loading skeleton.
- `src/components/admin/StatusBadge.jsx` — Auto-mapped high-contrast status pill (`confirmed`, `held`, `checked_in`, `refunded`, `now_showing`, `sold_out`, etc.) with optional dot/pulse/icon.
- `src/components/admin/SearchFilterBar.jsx` — Unified search input with clear button, quick filter pills with counts, optional select dropdowns, and right action slot.
- `src/components/admin/SplitInspectorLayout.jsx` — Responsive two-column layout with fluid main left workspace and sticky `~360px` right inspector aside.
- `src/components/admin/index.js` — Barrel re-exports for admin shell and UI primitives.
- `src/components/admin/movies/*` — `MovieFormModal`, `MovieActionModals` (`DeleteMovieModal`, `MovieDetailModal`, `BulkImportModal`), `MovieTelemetryWidgets`, `PosterThumbnail`, `movieCatalogUtils` for `AdminMoviesPage`.
- `src/components/admin/bookings/*` — `LiveTicketInspector` (`qrcode.react`, `FIX-04` clean bottom summary, PNG card export), `MiniTicketPrintModal` (58mm/80mm B&W laser/thermal stub), `BookingActionModals` (`ManualSaleModal`, `RefundConfirmModal`), `bookingUtils` for `AdminBookingsPage`.
- `src/components/common/ProtectedRoute.jsx` — RBAC route guard; props `allowedRoles`, `currentRole`; redirects to `/login` with `state.from`.
- `src/context/AuthContext.jsx` — Session provider; exports `AuthProvider`; context value `user`, `token`, `role`, `isAuthenticated`, `remembered`, `login`, `register`, `logout`; persists access + refresh tokens via `authStorage` and syncs on `cinelux:auth-session` refresh/expiry events.
- `src/context/useAuth.js` — Auth context and hook; exports `AuthContext`, `useAuth`; throws outside `AuthProvider`.
- `src/assets/auth/*.svg` — Nine login icons used by `LoginPage` (brand-clapper, at-icon, lock-icon, eye-icon, arrow-right, shield-lock, role-applied, footer-shield, masks-badge).

## Services / API

- `src/services/apiClient.js` — ⚠ Axios instance; default export with baseURL `VITE_API_BASE_URL`, Bearer token from `cinelux_token`, and single-flight `401` → `POST /auth/refresh` retry that rewrites the stored token pair and emits `cinelux:auth-session` events.
- `src/services/authStorage.js` — Session persistence contract; exports `TOKEN_KEY`, `REFRESH_TOKEN_KEY`, `USER_KEY`, `REMEMBER_KEY`, `AUTH_SESSION_EVENT`, `readStoredSession`, `readAccessToken`, `readRefreshToken`, `persistSession`, `updateStoredTokens`, `clearSession`, `notifyAuthSession`, `onAuthSessionEvent`.
- `src/lib/queryClient.js` — Shared TanStack Query client (`staleTime` 30 s, `gcTime` 5 min, retry policy skipping 400/401/403/404/422, no mutation retries); mounted by `src/main.jsx` through `QueryClientProvider`.
- `src/services/cinemaService.js` — ⚠ Single mock/live service object toggled by `VITE_USE_MOCK_API`; exports `cinemaService` with `getUsers`, `login`, `register`, `getMovies`, `getMovieById`, `getDashboardMetrics`, `getHalls`, `updateHallLayout`, `getShowtimes`, `createShowtime`, `getSeatMap`, `holdSeats`, `releaseSeats`, `getBookings`, `createBooking`, `checkInBooking`, `refundBooking`, `releaseBookingHold`.
- `src/utils/pricingCalculator.js` — ⚠ Shared pricing contract for seats/checkout; exports `calculateOrderTotals(seats, options)` returning `ticketCount`, `subtotal`, `imaxSurcharge`, `serviceFee`, `tax`, `total`; defaults surcharge 1.00, service fee 0.20, tax 8.25%.

## Mock Data

- `src/data/movies.json` — ⚠ Array (5 baseline titles: `mov_dune_p2`, `mov_oppenheimer`, `mov_spiderman`, `mov_interstellar`, `mov_furiosa`); `id`, `title`, `slug`, `posterUrl`, `durationMinutes`, `director`, `rating`, `rottenTomatoesScore`, `genres`, `formats`, `status` (`NOW_SHOWING|COMING_SOON|ARCHIVED`), `releaseDate`, `grossVelocity`, `avgOccupancyRate`, `synopsis`.
- `src/data/seats.json` — ⚠ Single fallback showtime map (`st_1024_01`) used by `SeatGridPreview`; `showtimeId`, `hallId`, `hallName`, `showtimeLabel`, `holdDurationSeconds`, `matrix`, `pricingTiers`, `seats[]`.
- `src/data/seatInventory.json` — ⚠ Per-showtime explicit `soldSeats[]`, `heldSeats[]`, `blockedSeats[]` keyed by `showtimeId` (links `movieId` + `hallId` + `date` + `time`).
- `src/data/bookings.json` — ⚠ Array; `orderId`, `holdCode`, `ticketCode`, `showtimeId`, `movieId`, `hallId`, `source`, `status`, `customer`, `movieTitle`, `format`, `hall`, `showtime`, `seats[]`, `pricingBreakdown`, `payment`, `gateValidation`.
- `src/data/users.json` — ⚠ Array of demo accounts; `id`, `name`, `email`, `password`, `role` (`customer|scanner|admin`), `phone`, `avatarUrl`, `cinePassBalance`, `token`.
- `src/data/halls.json` — Array; `id`, `name`, `code`, `status`, `utilization`, `totalSeats`, `bookableSeats`, `features`, `curvedScreenLabel`, `specs`, `pricingTiers`, `matrix`.
- `src/data/showtimes.json` — Object; `date`, `timelineWindow{startHour,endHour,stepMinutes}`, `kpis`, `halls[]{hallId,hallName,tag,capacity,sessions[]{id,movieId,movieTitle,startTime,endTime,occupancyPercent,status,basePrice}}`.
- `src/data/dashboard.json` — Object; `availableDates[]`, `systemStatus`, `kpis{totalBookings,confirmedSales,occupancyRate}`, `turnoverAlert` (with `turnstileFlow.gateHealthPercent` + `buckets[]`), `showtimesOccupancy[]` (`movieId`, `hallId`), and `snapshotsByDate` (`2026-10-25`, `2026-10-26`).
- `public/posters/*.jpg` — Figma-scraped movie poster JPEGs (`dune-part-two.jpg`, `oppenheimer.jpg`, `furiosa.jpg`, `interstellar.jpg`, `spiderman.jpg`, `spider-verse.jpg`) referenced by `movies.json` and `dashboard.json`.

## Config / Env

- `.env.example` — ⚠ Mock/live switch; `VITE_USE_MOCK_API=true` (mock unless value is `"false"`), `VITE_API_BASE_URL=http://localhost:8000/api/v1`.
- `package.json` — Scripts `dev`, `build`, `lint`, `preview`; React 19, Vite 8, Tailwind 4, React Router 7, axios, `@tanstack/react-query`, lucide-react, qrcode.react.
- `vite.config.js` — Vite plugins `react()` and `tailwindcss()`; no aliases or proxies.
- `index.html` — Vite HTML entry mounting `#root`.
- `src/main.jsx` — Client entry; imports `index.css` and `App`, mounts `QueryClientProvider` (shared `queryClient`), renders under `StrictMode`.
- `src/index.css` — `@import "tailwindcss"` plus dark tokens (`#0B0E14`, `#111622`, `#F59E0B`) and Inter/JetBrains Mono font vars.
- `src/App.css` — Unused Vite scaffold styles; not imported anywhere.
- `eslint.config.js` — Flat ESLint config with React hooks and refresh plugins.
- `AGENTS.md` — ⚠ Agent rules: conditional Sheet/tracker status sync, Figma mirror (`docs/figma/README.md`) & key `my4V8oncIa4rgg2yYUEXD8`, Self-Update Rule.
- `docs/TASK_TRACKER.md` — Task source mirror: `T-01`–`T-30`, `FIX-01`–`FIX-05`, `API-01`–`API-13`, owners, routes, Figma node IDs.
- `docs/figma/README.md` — Local Figma mirror index (`Cinema-Page` / `my4V8oncIa4rgg2yYUEXD8`) linking all 13 screens (`docs/figma/screens/*.md`) and shared `docs/figma/tokens.json` so agents avoid re-scraping Figma.
- `.figma-refs/` — Local cached Figma screenshots and design reference assets (`seat-map.png`, etc.) stored in-repo for reuse without repeated Figma MCP downloads.
- `docs/AGENT_CONTEXT_BRIEF.md` — One-line pointer to tracker, repo map, contracts, handoffs, lessons.
- `docs/ai/contracts.md` — ⚠ Data shapes plus `cinemaService` signatures and mock toggle behavior.
- `docs/ai/handoff-protocol.md` — Agent ownership table, handoff templates, Token Discipline.
- `docs/ai/lessons.md` — Capped 30-line ledger for repeated fixes and missing context.
- `.agents/rules/cinelux-codebase-guardrails.md` — Always-on theme, ownership, data, Figma invariants, anti-loop rules.
- `.agents/skills/implement-cine-task/SKILL.md` — Workflow for `T-xx`/`FIX-xx`/`API-xx` implementation and tracker deltas.
- `.agents/skills/wire-rest-endpoint/SKILL.md` — Workflow for mock JSON contract plus `src/services/` wiring behind `VITE_USE_MOCK_API`.
