# Lessons

Cap 30 lines. Append one line per repeated bug, naming mismatch, or missing context; prune oldest. Format: `YYYY-MM-DD | TASK | lesson`.

2026-12-04 | T-14 | Keep dashboard dates, hall filters, and flow buckets in src/data/dashboard.json + halls.json via cinemaService, never hardcoded in UI.
2026-12-04 | T-14 | ESLint react-hooks/set-state-in-effect rejects sync setState in useEffect; initialize loading=true and update inside Promise callbacks or handlers.
2026-12-04 | T-14 | Seat availability belongs to showtimeId (movie+hall+time) in seatInventory.json + bookings.json, never shared across movies in a hall.
2026-12-04 | T-07 | Always set Status to In Review (never Done) after finishing a task so the user can test and review first.
2026-12-04 | GLOBAL | Check .figma-refs/ and docs/figma/ before calling Figma MCP; save any new Figma screenshots/refs in .figma-refs/ for reuse to save tokens and time.
