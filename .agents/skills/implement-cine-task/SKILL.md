---
name: implement-cine-task
description: Implement one CineLux T/FIX/API item within ownership and report tracker deltas.
---

# Implement CineLux Task

1. Read the `T/FIX/API` row in `docs/TASK_TRACKER.md` (owner, route, Figma node), `.figma-refs/` + `docs/figma/screens/*.md`, then `docs/ai/repo-map.md`; no directory sweeps. Reuse `.figma-refs/` before calling Figma MCP, and store any newly fetched Figma screenshots/refs in `.figma-refs/`.
2. Check `docs/ai/contracts.md` before editing shared services, schemas, `SeatGrid`, `seatStates`, or pricing.
3. Missing package: exact `npm install`, never silent. Set `Status` to `In Progress` while working and `In Review` when implementation finishes (never mark `Done` directly — the user tests and reviews first); update Google Sheet + mirror `docs/TASK_TRACKER.md` if `gsheets` is accessible, otherwise update `docs/TASK_TRACKER.md` directly and note `Sheet sync pending`.
