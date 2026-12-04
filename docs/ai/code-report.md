TASK: T-16 | STATUS: Done (Sheet + tracker updated; FIX-04 fixed)

- FILES: package.json, src/data/bookings.json, src/services/cinemaService.js, src/pages/admin/AdminBookingsPage.jsx, src/components/admin/bookings/*, src/App.jsx, docs/ai/contracts.md, docs/ai/repo-map.md, docs/TASK_TRACKER.md
- DONE: Installed qrcode.react; enriched bookings.json + added checkInBooking/refundBooking/releaseBookingHold; built /admin/bookings with 4 KPI cards, filterable orders table, CSV export, manual sale & refund modals, and FIX-04 Live Ticket Inspector
- VERIFY: npx eslint src/pages/admin/AdminBookingsPage.jsx src/components/admin/bookings src/services/cinemaService.js src/App.jsx (pass); npm run build (pass)
- BLOCK: none
- NEXT: T-17 Live Camera QR Scanner Modal (/admin/bookings)
