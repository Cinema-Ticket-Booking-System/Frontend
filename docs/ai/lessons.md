# Lessons

Cap 30 lines. Append one line per repeated bug, naming mismatch, or missing context; prune oldest. Format: `YYYY-MM-DD | TASK | lesson`.

2026-12-04 | T-14 | Keep dashboard dates, hall filters, and flow buckets in src/data/dashboard.json + halls.json via cinemaService, never hardcoded in UI.
2026-12-04 | T-14 | ESLint react-hooks/set-state-in-effect rejects sync setState in useEffect; initialize loading=true and update inside Promise callbacks or handlers.
2026-12-04 | T-14 | Seat availability belongs to showtimeId (movie+hall+time) in seatInventory.json + bookings.json, never shared across movies in a hall.
2026-12-05 | T-21/T-22 | Branch switch dropped src/pages/customer/{CheckoutPage,MyTicketsPage}.jsx (only in feat/auth-customer-flow); always run `npm run build` after merging and restore with `git checkout feat/auth-customer-flow -- <path>`.
2026-12-05 | T-23 | showtimes.json hall.capacity disagrees with halls.json matrix rows×columns (Hall 2: 64 vs 48, Hall 3: 210 vs 96); derive seat counts from halls.json matrix so slot availability matches getSeatMap().
2026-12-05 | T-26 | Intl date options without `month` render debug text ("2026 (day: 25)"); always pass a month in toLocaleDateString labels.
2026-12-05 | GSHEETS | PowerShell 5.1 `Get-Content -Raw`/`Set-Content` corrupts UTF-8 (mojibake + BOM) in docs; edit with the edit tool or Node `fs` UTF-8 instead.
2026-12-05 | DOCS | `src/data/*.json` drifted from `docs/ai/contracts.md` (bookings `date`/`holdExpiresInSeconds`, dashboard raw vs service keys); update interface + sample record whenever a data key changes.
2026-12-05 | T-26 | showtimes.json published one stale day (2026-10-24), so the scheduler's Today showed 0 sessions and the Weekly Grid repeated one day in every column; author an explicit `days[]` window with `session.date` and resolve each date in cinemaService (getShowtimes/getShowtimeWeek/findShowtimeRecord).
2026-12-05 | DATA | Store facts only in src/data/*.json; derive capacity/occupancy/seat inventory/pricing/dashboard in cinemaService + hallLayout.js (see docs/DATA_MODEL.md). Deleted seats.json/seatInventory.json/dashboard.json to stop Oct-24 drift and 140/64/210 vs 128/48/96 capacity splits.
2026-12-05 | BUILD | `dist/index.html` opened via file:// fails with "CORS policy … origin 'null'" because `type="module"` scripts are fetched; `npm run build` now inlines JS/CSS (scripts/inline-dist.mjs), uses base "./" + HashRouter on file://, and resolves posters via src/utils/assets.js.
2026-12-05 | BRAND | Favicon lives in `public/` with relative `./` hrefs (svg + ico + apple-touch-icon) so it survives the file:// build; regenerate/edit geometry via `npm run icons` (scripts/generate-favicon.mjs), never hand-edit the raster files.
2026-12-05 | T-17 | `checkInBooking`/`refundBooking`/`releaseBookingHold` resolve with the raw `runtimeBookings` record (no movieTitle/hall/showtime/seatDetails), so merge mutation results over the hydrated ledger row — replacing it blanks the inspector.
2026-12-05 | T-17 | My Tickets emits one QR per seat (`ticketCode-seat`), so gate check-in must admit that seat (`gateValidation.checkedInSeats`/`seatValidations`); only flip the order to CHECKED_IN when every seat is admitted, otherwise the next seat scan is falsely rejected.
2026-12-05 | T-08 | Cancellation is per seat too: `refundedSeats`/`seatRefunds` return individual passes to the seat map, the order only becomes REFUNDED when all seats are refunded, and admitted/refunded seats must be rejected by both refund and check-in.
2026-12-13 | T-09 | Backend auth rejects credentialed CORS (`allowCredentials(false)`) and rejects unknown `Origin` with 403 "Invalid CORS request"; the Vite `/api` proxy must strip `Origin`/`Referer` (localhost `VITE_API_BASE_URL` is rewritten to `/api/v1` in dev, remote URLs pass through).
2026-12-13 | T-09 | Spring backend roles are `ADMIN/STAFF/CUSTOMER` and `POST /auth/register` returns 201 `UserResponse` without a token; map roles in `cinemaService` (`STAFF`→`scanner`) and auto-login after register (verified live: 201 → 200 → session).
2026-12-13 | TOOLS | Windows PowerShell 5.1 strips `"` when passing `-d '{"k":"v"}'` to curl.exe, so the backend saw malformed JSON and answered 500. Write the body to a UTF-8 file and use `curl.exe --data-binary "@file.json"`, and never trust a 500 without reading the stack trace.
