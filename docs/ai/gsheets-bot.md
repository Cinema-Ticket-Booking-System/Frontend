# CineLux Google Sheets Bot

Service-account bot that gives agents and maintainers read/write access to the
task tracker spreadsheet declared in `.env`.

- Spreadsheet: `1n_91on4gb-CKNwX8X_k8Yg1P_7hSlfo8hfW_f7Uqisk`
- Code: `scripts/gsheets/` (`cli.mjs`, `auth.mjs`, `client.mjs`, `tracker.mjs`, `env.mjs`)
- Contract: the Google Sheet is task truth; `docs/TASK_TRACKER.md` is the mirror.
- No npm dependencies: Node 18+ `fetch` + `node:crypto` JWT signing + Sheets REST v4.

## One-time setup

1. **Enable the API** — Google Cloud Console → APIs & Services → Library →
   *Google Sheets API* → Enable, for the project that owns the service account.
2. **Create the key** — IAM & Admin → Service Accounts → your bot →
   Keys → Add key → JSON. Copy `client_email` and `private_key`.
3. **Share the sheet** — open the spreadsheet → Share → add `client_email`
   with the **Editor** role. Without this the API returns `403`.
4. **Configure `.env`** (gitignored):

```dotenv
GOOGLE_SPREADSHEET_ID="1n_91on4gb-CKNwX8X_k8Yg1P_7hSlfo8hfW_f7Uqisk"
GOOGLE_SERVICE_ACCOUNT_EMAIL="sheets-bot@<project>.iam.gserviceaccount.com"
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
# or: GOOGLE_APPLICATION_CREDENTIALS="./credentials/service-account.json"
```

Never prefix these with `VITE_` — Vite inlines those into the browser bundle.
`process.env` overrides `.env`, so CI can inject the same names as secrets.

5. **Verify**

```powershell
npm run sheets:ping
```

Expected: authenticated email (masked), spreadsheet title, and the five tabs
`Overview & Progress`, `Task Tracker`, `Mockup Fixes Checklist`,
`API Integration Tracker`, `API Integration Roadmap`.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run sheets:ping` | Auth check + tab inventory |
| `npm run sheets:read -- --id T-26` | Show indexed rows (`--tab`, `--json`, `--id`) |
| `npm run sheets:set -- --id T-26 --status "In Review"` | Update one row (`--notes`, `--mock-ready`, `--api-connected`, `--dry-run`) |
| `npm run sheets:sync` | `docs/TASK_TRACKER.md` → sheet, **dry-run**; add `--apply` to write |
| `npm run sheets:pull` | Sheet → `docs/TASK_TRACKER.md`, **dry-run**; add `--write` to write |
| `npm run sheets:roadmap` | `API_INTEGRATION_PROGRESS.md` → `API Integration Roadmap` tab, **dry-run**; add `--apply` to create/update rows + formatting |
| `npm --silent run sheets -- --help` | Full usage |

> `sync`/`pull` only mirror `docs/TASK_TRACKER.md` (`T-xx`, `FIX-xx`, legacy `API-01`–`API-13`). The audited backend roadmap lives on the `API Integration Roadmap` tab with `API-001`–`API-039`; read/set it with `--tab "API Integration Roadmap"`. The sheet is task truth: update status there first, then mirror `API_INTEGRATION_PROGRESS.md`. `sheets:roadmap --apply` seeds/refreshes the tab from the local progress mirror and can overwrite sheet-side edits, so use it for initial/structured re-sync, not routine status changes.

### Examples

```powershell
# Read the showtime task and the FIX-05 row
npm run sheets:read -- --id T-26
npm run sheets:read -- --id FIX-05

# Read or update a backend integration roadmap task on its own tab
npm run sheets:read -- --tab "API Integration Roadmap" --id API-008
npm run sheets:set -- --id API-008 --tab "API Integration Roadmap" --status "IN PROGRESS" --notes "Started"
npm run sheets:roadmap -- --apply

# Move T-26 to In Review with a note
npm run sheets:set -- --id T-26 --status "In Review" --notes "Horizontal Gantt landed"

# Preview then apply the whole tracker mirror
npm run sheets:sync
npm run sheets:sync -- --apply

# Adopt sheet statuses into the local mirror
npm run sheets:pull
npm run sheets:pull -- --write
```

## Safety rules

- **Dry-run by default** for `sync` and `pull`; writes require `--apply` / `--write`.
- **No status downgrades**: `sync` skips `Done → In Review` / `In Progress → Not Started`
  unless `--force` is passed. The sheet is truth, so `pull` is the usual fix for drift.
- Every write prints the previous value and the new value before applying.
- Column positions are resolved by **header name** (`Task ID`, `Fix ID`, `Endpoint ID`,
  `Status`, `Notes`, `Mock Ready`, `API Connected`), so moved/inserted columns are safe.
- Duplicate IDs (e.g. `FIX-05` also appears in the Overview tab) resolve to the
  canonical tracker tab, not the summary tab.
- Credentials are never logged; only a masked email (`sheets***@project…`) is printed.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `403` / "The caller does not have permission" | Share the spreadsheet with the service-account email as Editor |
| `403` on token exchange | Enable Google Sheets API in the service account's project |
| `invalid_grant` | Key does not match the account email, or the machine clock is off |
| `404` | Wrong `GOOGLE_SPREADSHEET_ID`, or the sheet was deleted |
| `Row "T-xx" was not found` | Run `npm run sheets:read` and confirm the tab/ID exists |
| `GOOGLE_PRIVATE_KEY looks malformed` | Keep the `BEGIN/END PRIVATE KEY` markers and `\n` escapes |

## Adding fields

`scripts/gsheets/tracker.mjs` holds the header aliases (`FIELD_ALIASES`) and the
markdown-table parser. Add the alias there, then expose a CLI flag in
`normalizeUpdateArgs()` / `commandSync()`.
