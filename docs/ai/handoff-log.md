2026-12-04 | T-13 | Built KpiCard, StatusBadge, SearchFilterBar, SplitInspectorLayout + barrel in src/components/admin/; Sheet+tracker Done
2026-12-04 | T-15 | Built AdminMoviesPage (/admin/movies) + CRUD/import modals + DCP/Genre/Terms widgets; Sheet+tracker Done
2026-12-04 | T-14 | Wired AdminDashboardPage 100% to src/data/*.json (multi-date snapshots, halls/movies enrichment, SVG posters) + updated docs/ai/*
2026-12-04 | T-14 | Normalized per-showtime seatInventory.json + bookings.json links; hold/order mutations sync seat map & dashboard KPIs
2026-12-04 | T-07 | Built CheckoutPage (/checkout) w/ timer, delivery, Card/Wallet/CinePass & FIX-02 totals; set In Review; added .figma-refs rule
2026-12-04 | T-08 | Built MyTicketsPage (/my-tickets) w/ upcoming/past tabs, QR passes, Wallet download & cancel/refund; refined T-07 handoff; In Review
2026-12-05 | DATA | Canonicalized mock data: movies/halls/showtimes/bookings store facts only; cinemaService derives capacity, seats, inventory, pricing, dashboard; removed seats.json/seatInventory.json/dashboard.json; ERD in docs/DATA_MODEL.md + docs/schema/*
2026-12-14 | T-09 | Added /forgot-password + /reset-password (AuthShell) over POST /auth/forgot-password and /auth/reset-password; login "Forgot key?" prefills email, mock mode issues a 15-minute demoResetToken (in-session password change, token single-use); Sheet+tracker notes updated (In Review)
