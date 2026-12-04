# CineLux Figma Mirror (`Cinema-Page`)

- **File Key:** `my4V8oncIa4rgg2yYUEXD8`
- **Synced:** `2026-12-04` (all 13 tracked frames captured at high fidelity)
- **Tokens:** [tokens.json](./tokens.json) (compare with `src/index.css`)
- **Asset Rule:** Temporary `figma.com/api/mcp/asset/*` URLs expire after 7 days and are intentionally omitted from this mirror. Use `lucide-react`, local `src/assets/`, and `src/data/*.json` media URLs.

## Usage for AI Agents

Check `.figma-refs/` (cached screenshots/assets) + the target file in `docs/figma/screens/` + `docs/figma/tokens.json` before calling Figma MCP tools again. Only call `get_screenshot` / `get_design_context` if a frame is missing or was updated in Figma after `2026-12-04`, and store any newly downloaded screenshots/references in `.figma-refs/` for reuse to save tokens and time.

## Mirrored Screens (13 / 13)

| Node ID | Screen | Size | Route(s) | Task(s) / Fix(es) | Mirror File |
| ------- | ------ | ---- | -------- | ----------------- | ----------- |
| `1:5767` | Movie Catalog / Discovery | `1280x2092` | `/`, `/movies`, `/now-showing`, `/coming-soon` | `T-21`, `T-22`, `T-28` | [screens/01-movie-catalog.md](./screens/01-movie-catalog.md) |
| `1:5255` | Movie Details & Showtimes Matrix | `1280x2091` | `/movies/:id` | `T-23`, `T-28` | [screens/02-movie-details.md](./screens/02-movie-details.md) |
| `1:4758` | Interactive Auditorium Seat Map | `1280x1332` | `/showtimes/:id/seats` | `T-05`, `T-06`, `T-10` (FIX-02 (shared calculateOrderTotals parity with Checkout)) | [screens/03-seat-map.md](./screens/03-seat-map.md) |
| `1:4360` | Checkout & Simulated Payment | `1280x1516` | `/checkout` | `T-07`, `T-10` (FIX-02 (shared calculateOrderTotals parity with Seat Selection)) | [screens/04-checkout.md](./screens/04-checkout.md) |
| `1:3895` | Digital QR E-Ticket & Booking History | `1280x1982` | `/my-tickets` | `T-08`, `T-10` | [screens/05-my-tickets.md](./screens/05-my-tickets.md) |
| `1:3761` | Auth — Login & Registration | `1280x1116.75` | `/login` | `T-04`, `T-09` (FIX-01 (Fixed: #0B0E14 full-viewport dark bg + high-contrast brand logo)) | [screens/06-login.md](./screens/06-login.md) |
| `1:4` | Admin — Sales & Occupancy Dashboard | `1280x1128` | `/admin/dashboard` | `T-12`, `T-13`, `T-14`, `T-18` (FIX-03 (contained horizontal progress bar in Occupancy Rate KPI; prevent bar overflow over Cap: 360)) | [screens/07-admin-dashboard.md](./screens/07-admin-dashboard.md) |
| `1:486` | Admin — Movie Management | `1280x1539` | `/admin/movies` | `T-15`, `T-18` | [screens/08-admin-movies.md](./screens/08-admin-movies.md) |
| `1:1187` | Admin — Auditoriums & Seats | `1280x1214` | `/admin/auditoriums` | `T-24`, `T-25`, `T-29` | [screens/09-admin-auditoriums.md](./screens/09-admin-auditoriums.md) |
| `1:1926` | Admin — Bookings Ledger | `1280x1689.5` | `/admin/bookings` | `T-16`, `T-19` (FIX-04 (remove duplicate customer/payment block at top of Live Ticket Inspector; keep clean bottom summary with qrcode.react)) | [screens/10-admin-bookings.md](./screens/10-admin-bookings.md) |
| `1:2639` | Admin — Showtimes Matrix | `1280x1182` | `/admin/showtimes` | `T-26`, `T-27`, `T-29`, `T-30` (FIX-05 (render 10:00–00:00 Gantt hours horizontally across top axis; add whitespace-nowrap on KPI values)) | [screens/11-admin-showtimes.md](./screens/11-admin-showtimes.md) |
| `1:3165` | Admin — System Settings | `1280x1734` | `/admin/settings` | `T-20` | [screens/12-admin-settings.md](./screens/12-admin-settings.md) |
| `1:3636` | Staff Gate Check-In Scanner | `390x884` | `/admin/bookings (modal / mobile)` | `T-17` | [screens/13-staff-gate-scanner.md](./screens/13-staff-gate-scanner.md) |
