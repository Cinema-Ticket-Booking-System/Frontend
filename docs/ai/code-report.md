TASK: T-14 | STATUS: Done (Sheet + tracker updated; normalized seatInventory model)

- FILES: src/data/seatInventory.json, src/data/bookings.json, src/services/cinemaService.js, docs/ai/contracts.md, docs/ai/repo-map.md, docs/ai/lessons.md
- DONE: Normalized per-showtime seat availability into seatInventory.json (linked to bookings.json, halls.json, dashboard.json); holdSeats/createBooking mutate showtime inventory + dashboard KPIs
- VERIFY: verify_cinema_service.mjs + verify_ssr_render.mjs (pass); npx eslint (pass); npm run build (pass)
- BLOCK: Live Chrome DevTools browser pass awaits user enabling chrome://inspect/#remote-debugging
- NEXT: T-16 Bookings & Orders Ledger (/admin/bookings) + FIX-04
