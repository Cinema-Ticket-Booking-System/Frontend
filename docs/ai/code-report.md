TASK: T-17 | STATUS: Done (Google Sheet + docs/TASK_TRACKER.md updated)

- FILES: src/components/admin/bookings/GateScannerModal.jsx (new), src/components/admin/bookings/LiveTicketInspector.jsx, src/pages/admin/AdminBookingsPage.jsx, src/index.css, package.json/package-lock.json (jsqr), docs/TASK_TRACKER.md, docs/ai/repo-map.md, docs/ai/lessons.md
- DONE: Staff Gate Check-In Scanner modal wired from the Bookings header + inspector "Open Camera" (Scanner/Admin only). Live viewfinder with gold corner brackets + laser sweep, `BarcodeDetector` QR decode with `jsqr` canvas fallback, camera cancel/12s timeout + stream cleanup, manual ticket lookup, high-contrast VALID/REJECTED/CHECKED-IN card (movie, showtime, auditorium, seat, ticket ID), turnstile A/B/C selector, session audit trail persisted across modal reopen.
- VERIFY: npx eslint src/components/admin/bookings/GateScannerModal.jsx src/components/admin/bookings/LiveTicketInspector.jsx src/pages/admin/AdminBookingsPage.jsx (pass); npm run build (pass); browser: manual code admit (BK-88420), duplicate scan rejection, unknown-code rejection, JSON QR payload admit, live camera scan rejection, Preview: Rejected state, camera cancel/timeout fallback, ledger + inspector + KPI sync.
- BLOCK: none (camera permission prompt cannot be granted inside the embedded browser — the 12s timeout path was verified; jsQR decoded the on-screen pass payload).
- NEXT: T-18/T-19 API wiring for dashboard/movie CRUD and bookings/refund/verify-qr endpoints.

