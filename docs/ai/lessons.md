# Lessons

Cap 30 lines. Append one line per repeated bug, naming mismatch, or missing context; prune oldest. Format: `YYYY-MM-DD | TASK | lesson`.

2026-12-04 | T-14 | Keep dashboard dates, hall filters, and flow buckets in src/data/dashboard.json + halls.json via cinemaService, never hardcoded in UI.
2026-12-04 | T-14 | ESLint react-hooks/set-state-in-effect rejects sync setState in useEffect; initialize loading=true and update inside Promise callbacks or handlers.
2026-12-04 | T-14 | Seat availability belongs to showtimeId (movie+hall+time) in seatInventory.json + bookings.json, never shared across movies in a hall.
2026-12-05 | T-21/T-22 | Branch switch dropped src/pages/customer/{CheckoutPage,MyTicketsPage}.jsx (only in feat/auth-customer-flow); always run `npm run build` after merging and restore with `git checkout feat/auth-customer-flow -- <path>`.
2026-12-05 | T-07/T-08 | Customer tickets must be scoped by `accountId`/`accountEmail` (fallback `customer.email`); never fall back to the full mock ledger or keep a "show all demo orders" toggle, and guard `/checkout` + `/my-tickets` against signed-out sessions.
