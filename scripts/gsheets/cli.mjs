#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

import { loadConfig, maskEmail, ROOT } from "./env.mjs";
import { requestAccessToken } from "./auth.mjs";
import { columnLetter, createSheetsClient, toRange } from "./client.mjs";
import {
  cleanCell,
  indexSheetValues,
  parseMarkdownTracker,
  replaceRowCells,
} from "./tracker.mjs";

const TRACKER_PATH = path.join(ROOT, "docs", "TASK_TRACKER.md");

const color = (() => {
  const enabled =
    process.stdout.isTTY && !process.env.NO_COLOR && !process.env.CI;
  const wrap = (code) => (text) => (enabled ? `\u001b[${code}m${text}\u001b[0m` : String(text));
  return {
    bold: wrap("1"),
    dim: wrap("2"),
    red: wrap("31"),
    green: wrap("32"),
    yellow: wrap("33"),
    blue: wrap("36"),
    gray: wrap("90"),
  };
})();

function log(message = "") {
  process.stdout.write(`${message}\n`);
}

function fail(message) {
  process.stderr.write(`${color.red("✖")} ${message}\n`);
  process.exitCode = 1;
}

function usage() {
  log(`${color.bold("CineLux Google Sheets bot")} — service-account access to the task tracker sheet

${color.bold("Usage")}
  node scripts/gsheets/cli.mjs <command> [options]

${color.bold("Commands")}
  ping                     Verify credentials + list tabs and detected task rows
  read [--tab NAME]        Print indexed rows (default: all tabs)
       [--id T-26] [--json]
  set --id T-26            Update a row by ID (Status / Notes / Mock / API)
       [--status VALUE] [--notes TEXT] [--mock-ready VALUE]
       [--api-connected VALUE] [--tab NAME] [--dry-run]
  sync [--apply] [--force] Mirror docs/TASK_TRACKER.md into the sheet (dry-run by default)
  pull [--write]           Show sheet -> tracker differences (writes only with --write)
  tabs                     List worksheet tabs only

${color.bold("Options")}
  --env FILE               Alternate env file (default: .env)
  --timeout MS             HTTP timeout in milliseconds (default: 25000)
  --json                   Machine-readable output
  --help                   Show this help

${color.bold("Notes")}
  • Credentials come from .env: GOOGLE_SPREADSHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY
    (or GOOGLE_APPLICATION_CREDENTIALS pointing at the service-account JSON).
  • The spreadsheet must be shared with the service-account email as Editor.
  • Writes always print the before/after values. Use --dry-run to preview.
  • sync never downgrades a status (Done -> In Review) unless you pass --force.
`);
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) {
      args._.push(token);
      continue;
    }
    const [rawKey, inlineValue] = token.slice(2).split("=");
    const key = rawKey.trim();
    if (inlineValue !== undefined) {
      args[key] = inlineValue;
      continue;
    }
    const next = argv[index + 1];
    if (next !== undefined && !next.startsWith("--")) {
      args[key] = next;
      index += 1;
    } else {
      args[key] = true;
    }
  }
  return args;
}

function canonicalStatus(value = "") {
  const normalized = cleanCell(value).toLowerCase().replace(/\s+/g, " ");
  if (normalized === "completed" || normalized === "complete" || normalized === "done") {
    return "Done";
  }
  if (!normalized) return "";
  return cleanCell(value);
}

function sameValue(a, b) {
  return (
    cleanCell(a).toLowerCase().replace(/\s+/g, " ") ===
    cleanCell(b).toLowerCase().replace(/\s+/g, " ")
  );
}

async function connect(args) {
  const config = loadConfig(
    args.env ? { envFile: String(args.env) } : undefined,
  );
  if (config.errors.length > 0) {
    throw new Error(
      `Configuration problem (${config.envPath}):\n  - ${config.errors.join("\n  - ")}`,
    );
  }

  const timeoutMs = Number(args.timeout) > 0 ? Number(args.timeout) : 25000;
  const { accessToken } = await requestAccessToken({
    clientEmail: config.clientEmail,
    privateKey: config.privateKey,
    timeoutMs,
  });

  const client = createSheetsClient({
    accessToken,
    spreadsheetId: config.spreadsheetId,
    timeoutMs,
  });

  const metadata = await client.metadata();
  const tabs = (metadata.sheets || [])
    .map((sheet) => sheet.properties)
    .filter(Boolean)
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map((properties) => ({
      title: properties.title,
      sheetId: properties.sheetId,
      rows: properties.gridProperties?.rowCount ?? 0,
      columns: properties.gridProperties?.columnCount ?? 0,
    }));

  return { config, client, metadata, tabs };
}

async function loadTabIndex(client, tab) {
  const values = (await client.getValues(tab.title, "A1:AZ600")).values || [];
  return { tab, values, index: indexSheetValues(values) };
}

const STATUS_RANK = {
  "not started": 0,
  backlog: 0,
  todo: 0,
  "in progress": 1,
  blocked: 1,
  "in review": 2,
  done: 3,
  completed: 3,
};

function statusRank(value = "") {
  return STATUS_RANK[cleanCell(value).toLowerCase().replace(/\s+/g, " ")] ?? 1;
}

function isStatusDowngrade(current, next) {
  return statusRank(next) < statusRank(current);
}

/**
 * Prefers the canonical tracker tab over overview/summary tabs that repeat
 * the same IDs (the Overview tab re-lists FIX-01..FIX-05 without a Status column).
 */
function scoreTabEntry(loaded) {
  if (!loaded.index) return Number.NEGATIVE_INFINITY;
  let score = Math.min(loaded.index.rows.length, 60);
  if (loaded.index.fields.statusIndex >= 0) score += 100;
  if (loaded.index.fields.notesIndex >= 0) score += 10;
  if (/overview|summary|progress|readme|index/i.test(loaded.tab.title)) {
    score -= 200;
  }
  return score;
}

function pickBestMatch(entries, id) {
  let best = null;
  for (const loaded of entries) {
    const sheetRow = loaded.index?.byId.get(id);
    if (!sheetRow) continue;
    const score = scoreTabEntry(loaded);
    if (!best || score > best.score) {
      best = { loaded, sheetRow, score };
    }
  }
  return best;
}

/** Finds the canonical tab holding `id`, preferring tracker tabs over summaries. */
async function locateRow(client, tabs, id, preferredTab) {
  const ordered = preferredTab
    ? tabs.filter((tab) => tab.title === preferredTab)
    : tabs;

  if (preferredTab && ordered.length === 0) {
    throw new Error(`Worksheet "${preferredTab}" was not found.`);
  }

  const scanned = [];
  const entries = [];
  for (const tab of ordered) {
    const loaded = await loadTabIndex(client, tab);
    entries.push(loaded);
    scanned.push({
      title: tab.title,
      hasHeader: Boolean(loaded.index),
      rowCount: loaded.index?.rows.length ?? 0,
    });
  }

  const match = pickBestMatch(entries, id);
  if (match) {
    return {
      ...match.loaded,
      row: match.sheetRow,
      scanned,
    };
  }

  const detail = scanned
    .map((entry) => `  - ${entry.title}: ${entry.hasHeader ? `${entry.rowCount} tracked rows` : "no header row"}`)
    .join("\n");
  throw new Error(
    `Row "${id}" was not found in any worksheet.\n${detail || "  (no tabs scanned)"}`,
  );
}

function printTabs(tabs) {
  log(color.bold("Worksheet tabs"));
  for (const tab of tabs) {
    log(
      `  • ${tab.title} ${color.gray(
        `(${tab.rows} rows × ${tab.columns} cols, id ${tab.sheetId})`,
      )}`,
    );
  }
}

function normalizeUpdateArgs(args) {
  const updates = {};
  if (args.status !== undefined) updates.status = String(args.status);
  if (args.notes !== undefined) updates.notes = String(args.notes);
  if (args["mock-ready"] !== undefined) updates.mockReady = String(args["mock-ready"]);
  if (args["api-connected"] !== undefined) updates.apiConnected = String(args["api-connected"]);
  return updates;
}

const FIELD_LABEL = {
  status: "Status",
  notes: "Notes",
  mockReady: "Mock Ready",
  apiConnected: "API Connected",
};

async function commandPing(args) {
  const { config, tabs, metadata } = await connect(args);
  log(`${color.green("✔")} Authenticated ${color.bold(maskEmail(config.clientEmail))}`);
  log(`  Spreadsheet: ${color.bold(metadata.properties?.title || "(untitled)")}`);
  log(`  ID: ${config.spreadsheetId}`);
  printTabs(tabs);
}

async function commandTabs(args) {
  const { config, tabs } = await connect(args);
  log(color.gray(`Spreadsheet ${config.spreadsheetId}`));
  printTabs(tabs);
}

async function commandRead(args) {
  const { client, tabs } = await connect(args);
  const idFilter = args.id ? String(args.id).toUpperCase() : null;
  const preferredTab = args.tab ? String(args.tab) : null;
  const output = [];

  for (const tab of tabs) {
    if (preferredTab && tab.title !== preferredTab) continue;
    const { values, index } = await loadTabIndex(client, tab);
    if (!index) {
      output.push({ tab: tab.title, rows: [], note: "no header row detected" });
      continue;
    }
    const rows = (idFilter
      ? index.rows.filter((row) => row.id === idFilter)
      : index.rows
    ).map((row) => ({
      id: row.id,
      row: row.rowNumber,
      ...(index.fields.statusIndex >= 0 ? { status: row.status } : {}),
      ...(index.fields.notesIndex >= 0
        ? { notes: row.notes.slice(0, 120) }
        : {}),
      ...(index.fields.mockReadyIndex >= 0
        ? { mockReady: row.mockReady }
        : {}),
      ...(index.fields.apiConnectedIndex >= 0
        ? { apiConnected: row.apiConnected }
        : {}),
      values: values[row.rowNumber - 1],
    }));
    output.push({
      tab: tab.title,
      headerRow: index.headerRowNumber,
      headers: index.headers,
      rows,
    });
  }

  if (idFilter && !output.some((entry) => entry.rows.length > 0)) {
    throw new Error(`No row found for "${idFilter}".`);
  }

  if (args.json) {
    log(JSON.stringify(output, null, 2));
    return;
  }

  for (const entry of output) {
    log(color.bold(`\n${entry.tab}`));
    if (entry.note) {
      log(`  ${color.gray(entry.note)}`);
      continue;
    }
    if (entry.rows.length === 0) {
      log(`  ${color.gray("no matching rows")}`);
      continue;
    }
    for (const row of entry.rows) {
      const bits = [`row ${row.row}`, row.id];
      if (row.status) bits.push(`status=${row.status}`);
      if (row.mockReady) bits.push(`mock=${row.mockReady}`);
      if (row.apiConnected) bits.push(`api=${row.apiConnected}`);
      log(`  • ${bits.join(" · ")}`);
    }
  }
}

async function commandSet(args) {
  const id = args.id ? String(args.id).toUpperCase() : null;
  if (!id) throw new Error("set requires --id (for example: --id T-26).");

  const updates = normalizeUpdateArgs(args);
  if (Object.keys(updates).length === 0) {
    throw new Error("set requires at least one of --status, --notes, --mock-ready, --api-connected.");
  }

  const { client, tabs } = await connect(args);
  const located = await locateRow(
    client,
    tabs,
    id,
    args.tab ? String(args.tab) : null,
  );
  const { index, tab } = located;

  const data = [];
  const changes = [];

  for (const [field, value] of Object.entries(updates)) {
    const columnIndex = index.fields[`${field}Index`];
    if (columnIndex === undefined || columnIndex < 0) {
      throw new Error(
        `Worksheet "${tab.title}" has no "${FIELD_LABEL[field]}" column.`,
      );
    }
    const current = located.row[field] ?? "";
    const next = field === "status" ? canonicalStatus(value) : value;
    const range = `${toRange(tab.title).split("!")[0]}!${columnLetter(
      columnIndex,
    )}${located.row.rowNumber}`;
    data.push({ range, values: [[next]] });
    changes.push({ field, current, next, range });
  }

  if (args.json) {
    log(JSON.stringify({ id, tab: tab.title, changes, dryRun: Boolean(args["dry-run"]) }, null, 2));
  } else {
    log(color.bold(`${id} · ${tab.title}`));
    for (const change of changes) {
      const changed = !sameValue(change.current, change.next);
      log(
        `  ${FIELD_LABEL[change.field]}: ${color.gray(change.current || "(empty)")} -> ${
          changed ? color.green(change.next) : color.gray(change.next)
        } ${color.gray(change.range)}`,
      );
    }
  }

  if (args["dry-run"]) {
    log(color.yellow("\nDry run: nothing written (remove --dry-run to apply)."));
    return;
  }

  await client.batchUpdateValues(data);
  log(color.green(`\n✔ Updated ${changes.length} cell(s) in "${tab.title}".`));
}

async function commandSync(args) {
  const markdown = readFileSync(TRACKER_PATH, "utf8");
  const tracker = parseMarkdownTracker(markdown);
  const { client, tabs } = await connect(args);
  const apply = Boolean(args.apply);

  const plan = [];
  const tabIndexes = new Map();

  for (const tab of tabs) {
    const loaded = await loadTabIndex(client, tab);
    if (loaded.index) tabIndexes.set(tab.title, loaded);
  }
  const entries = [...tabIndexes.values()];

  const blocked = [];

  for (const row of tracker.byId.values()) {
    const fieldsToSync = [
      ["status", canonicalStatus(row.status)],
      ...(row.kind === "api"
        ? [
            ["mockReady", row.mockReady],
            ["apiConnected", row.apiConnected],
          ]
        : []),
    ];

    const target = pickBestMatch(entries, row.id);

    if (!target) {
      plan.push({ id: row.id, action: "missing-in-sheet", changes: [] });
      continue;
    }

    const changes = [];
    for (const [field, next] of fieldsToSync) {
      if (!next) continue;
      const columnIndex = target.loaded.index.fields[`${field}Index`];
      if (columnIndex === undefined || columnIndex < 0) continue;
      const current = target.sheetRow[field] ?? "";
      if (sameValue(current, next)) continue;

      if (
        field === "status" &&
        isStatusDowngrade(current, next) &&
        !args.force
      ) {
        blocked.push({ id: row.id, current, next });
        continue;
      }

      changes.push({
        field,
        current,
        next,
        range: `${toRange(target.loaded.tab.title).split("!")[0]}!${columnLetter(
          columnIndex,
        )}${target.sheetRow.rowNumber}`,
      });
    }

    plan.push({
      id: row.id,
      action: changes.length > 0 ? "update" : "in-sync",
      tab: target.loaded.tab.title,
      changes,
    });
  }

  const actionable = plan.filter((entry) => entry.action === "update");
  const missing = plan.filter((entry) => entry.action === "missing-in-sheet");

  if (args.json) {
    log(JSON.stringify({ apply, actionable, missing, blocked }, null, 2));
  } else {
    log(
      `${color.bold("Tracker -> Sheet")} ${color.gray(
        `(${tracker.byId.size} tracker rows, ${plan.length - missing.length} matched)`,
      )}`,
    );
    for (const entry of actionable) {
      log(`  • ${entry.id} ${color.gray(entry.tab)}`);
      for (const change of entry.changes) {
        log(
          `      ${FIELD_LABEL[change.field]}: ${color.gray(change.current || "(empty)")} -> ${color.green(
            change.next,
          )}`,
        );
      }
    }
    for (const entry of blocked) {
      log(
        `  • ${entry.id} ${color.yellow(
          `skipped downgrade: ${entry.current} -> ${entry.next} (use --force)`,
        )}`,
      );
    }
    if (missing.length > 0) {
      log(
        `\n${color.yellow("Not in sheet:")} ${missing.map((entry) => entry.id).join(", ")}`,
      );
    }
    if (actionable.length === 0) log(color.green("  Everything already matches."));
  }

  if (!apply) {
    log(
      color.yellow(
        `\nDry run: ${actionable.length} row(s) would change. Re-run with --apply to write.`,
      ),
    );
    return;
  }

  const batches = new Map();
  for (const entry of actionable) {
    const list = batches.get(entry.tab) || [];
    for (const change of entry.changes) {
      list.push({ range: change.range, values: [[change.next]] });
    }
    batches.set(entry.tab, list);
  }

  for (const data of batches.values()) {
    await client.batchUpdateValues(data);
  }
  log(color.green(`\n✔ Applied ${actionable.length} row update(s) to the sheet.`));
}

async function commandPull(args) {
  const markdown = readFileSync(TRACKER_PATH, "utf8");
  const tracker = parseMarkdownTracker(markdown);
  const { client, tabs } = await connect(args);

  const entries = [];
  for (const tab of tabs) {
    const loaded = await loadTabIndex(client, tab);
    if (loaded.index) entries.push(loaded);
  }

  const replacements = new Map();
  const report = [];

  for (const row of tracker.byId.values()) {
    const match = pickBestMatch(entries, row.id);
    if (!match) {
      report.push({ id: row.id, action: "missing-in-sheet" });
      continue;
    }
    const remote = { row: match.sheetRow, tab: match.loaded.tab.title };
    const updates = {};
    if (
      row.table.fields.statusIndex >= 0 &&
      remote.row.status &&
      !sameValue(row.status, remote.row.status)
    ) {
      updates[row.table.fields.statusIndex] = canonicalStatus(remote.row.status);
      report.push({
        id: row.id,
        action: "status",
        from: row.status,
        to: canonicalStatus(remote.row.status),
      });
    }
    if (
      row.kind === "api" &&
      row.table.fields.mockReadyIndex >= 0 &&
      remote.row.mockReady &&
      !sameValue(row.mockReady, remote.row.mockReady)
    ) {
      updates[row.table.fields.mockReadyIndex] = remote.row.mockReady;
      report.push({
        id: row.id,
        action: "mock-ready",
        from: row.mockReady,
        to: remote.row.mockReady,
      });
    }
    if (
      row.kind === "api" &&
      row.table.fields.apiConnectedIndex >= 0 &&
      remote.row.apiConnected &&
      !sameValue(row.apiConnected, remote.row.apiConnected)
    ) {
      updates[row.table.fields.apiConnectedIndex] = remote.row.apiConnected;
      report.push({
        id: row.id,
        action: "api-connected",
        from: row.apiConnected,
        to: remote.row.apiConnected,
      });
    }

    if (Object.keys(updates).length > 0) {
      replacements.set(
        row.lineIndex,
        replaceRowCells(tracker.lines[row.lineIndex], updates, row.table.widths),
      );
    }
  }

  if (args.json) {
    log(JSON.stringify({ write: Boolean(args.write), report }, null, 2));
  } else {
    log(color.bold("Sheet -> Tracker"));
    for (const entry of report) {
      if (entry.action === "missing-in-sheet") {
        log(`  • ${entry.id} ${color.yellow("missing in sheet")}`);
      } else {
        log(
          `  • ${entry.id} ${entry.action}: ${color.gray(entry.from)} -> ${color.green(entry.to)}`,
        );
      }
    }
    if (report.length === 0) log(color.green("  Everything already matches."));
  }

  if (!args.write) {
    log(
      color.yellow(
        `\nDry run: ${replacements.size} line(s) would change in docs/TASK_TRACKER.md. Re-run with --write to apply.`,
      ),
    );
    return;
  }

  if (replacements.size === 0) {
    log(color.green("\nNothing to write."));
    return;
  }

  const lines = [...tracker.lines];
  for (const [lineIndex, content] of replacements) lines[lineIndex] = content;
  writeFileSync(TRACKER_PATH, lines.join("\n"), "utf8");
  log(color.green(`\n✔ Updated ${replacements.size} row(s) in docs/TASK_TRACKER.md.`));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const command = args._[0] || (args.help ? "help" : "");

  if (args.help || command === "help") {
    usage();
    return;
  }

  switch (command) {
    case "ping":
      await commandPing(args);
      break;
    case "tabs":
      await commandTabs(args);
      break;
    case "read":
      await commandRead(args);
      break;
    case "set":
      await commandSet(args);
      break;
    case "sync":
      await commandSync(args);
      break;
    case "pull":
      await commandPull(args);
      break;
    default:
      usage();
      process.exitCode = 1;
  }
}

main().catch((error) => {
  fail(error?.message || String(error));
});
