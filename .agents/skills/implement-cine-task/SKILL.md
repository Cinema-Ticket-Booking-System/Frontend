---
name: implement-cine-task
description: Implement one CineLux T/FIX/API item within ownership and report tracker deltas.
---

# Implement CineLux Task

1. Read the `T/FIX/API` row in `docs/TASK_TRACKER.md` (owner, route, Figma node), `.figma-refs/` + `docs/figma/screens/*.md`, then `docs/ai/repo-map.md`; no directory sweeps. Reuse `.figma-refs/` before calling Figma MCP, and store any newly fetched Figma screenshots/refs in `.figma-refs/`.
2. Check `docs/ai/contracts.md` before editing shared services, schemas, `SeatGrid`, `seatStates`, or pricing.
3. Missing package: exact `npm install`, never silent. When a task is processing (`In Progress`/`In Review`) or completed (`Done`), update `Status` directly in Google Sheet + mirror `docs/TASK_TRACKER.md` if `gsheets` is accessible; otherwise update `docs/TASK_TRACKER.md` directly and note `Sheet sync pending`.
4. Sheet access without an MCP `gsheets` tool: `npm run sheets:read -- --id T-26` to read, `npm run sheets:set -- --id T-26 --status "In Review"` to write, `npm run sheets:pull -- --write` to mirror the sheet into `docs/TASK_TRACKER.md`. Never use `sheets:sync --force` (it can downgrade completed work). See `docs/ai/gsheets-bot.md`.
