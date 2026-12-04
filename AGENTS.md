# CineLux Agent Rules

## Sources

- Sheet `1n_91on4gb-CKNwX8X_k8Yg1P_7hSlfo8hfW_f7Uqisk` is task truth; mirror `docs/TASK_TRACKER.md`.
- Figma `my4V8oncIa4rgg2yYUEXD8` (local cache: `.figma-refs/` + mirror `docs/figma/README.md`, node IDs in tracker) · paths `docs/ai/repo-map.md` · shapes `docs/ai/contracts.md` · handoffs `docs/ai/handoff-protocol.md`.

## Tracker

1. If `gsheets` is accessible: read the Sheet (`gsheets readonly read`) before `T-xx`/`FIX-xx`/`API-xx` work; when a task is processing set `Status` to `In Progress`, and when implementation finishes set `Status` to `In Review` (plus `Mock Ready`, `API Connected`, notes) directly in the Google Sheet, then mirror `docs/TASK_TRACKER.md`. Never mark `Done` without explicit user review/approval. No destructive `gsheets` commands.
2. If the AI agent cannot access Google Sheets (e.g., `gsheets` disconnected or non-Google-Sheets AI agent): update `Status` (`In Progress` / `In Review`, never `Done` before user review) and notes directly in `docs/TASK_TRACKER.md`, and note `Sheet sync pending`.

## UI

Check `.figma-refs/` (cached Figma screenshots/references) and `docs/figma/` (`README.md`, `tokens.json`, `screens/*.md`) before screen UI; call `figma_figma` (`create_session` -> `get_design_context` + screenshot) only if the local cache/mirror is missing or stale, and store any newly fetched Figma screenshots/references in `.figma-refs/` for reuse to save tokens and time.

## Self-Update Rule

Repeated bug, naming mismatch, or missing context -> append `YYYY-MM-DD | TASK | lesson` to `docs/ai/lessons.md`; max 30 lines, prune oldest, no duplicates.
