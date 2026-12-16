#!/usr/bin/env node
import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { loadConfig, maskEmail, ROOT } from "./env.mjs";
import { requestAccessToken } from "./auth.mjs";
import { columnLetter, createSheetsClient, quoteTitle } from "./client.mjs";
import { cleanCell } from "./tracker.mjs";

const PROGRESS_PATH = path.join(ROOT, "API_INTEGRATION_PROGRESS.md");
const TAB_TITLE = "API Integration Roadmap";
const STATUSES = new Set(["PENDING", "IN PROGRESS", "BLOCKED", "REVIEW", "COMPLETED"]);

const HEADERS = [
  "Task ID",
  "Phase",
  "Title",
  "Status",
  "Dependencies",
  "Objective",
  "Scope",
  "Likely Files",
  "Implementation Steps",
  "Acceptance Criteria",
  "Testing Instructions",
  "Notes",
];

const COLUMN_WIDTHS = [105, 185, 245, 120, 180, 340, 340, 320, 400, 390, 390, 320];

function phaseFor(taskNumber) {
  if (taskNumber <= 4) return "Phase 1 — Audit & Planning";
  if (taskNumber <= 8) return "Phase 2 — API Infrastructure";
  if (taskNumber <= 15) return "Phase 3 — Auth & User Management";
  if (taskNumber <= 18) return "Phase 4 — General Data";
  if (taskNumber <= 25) return "Phase 5 — Seats & Booking";
  if (taskNumber <= 30) return "Phase 6 — Payment";
  if (taskNumber <= 34) return "Phase 7 — Tickets & Check-in";
  return "Phase 8 — Final Verification";
}

function plain(value = "") {
  return cleanCell(value).replace(/`/g, "").replace(/\s+/g, " ").trim();
}

function parseStatus(rawValue = "") {
  const trimmed = rawValue.trim();
  const upper = trimmed.toUpperCase();
  const status = [...STATUSES].find(
    (candidate) =>
      upper === candidate ||
      upper.startsWith(`${candidate} `) ||
      upper.startsWith(`${candidate}.`) ||
      upper.startsWith(`${candidate}—`),
  );
  if (!status) {
    throw new Error(`Unsupported roadmap status: "${trimmed}"`);
  }
  const notes = plain(
    trimmed.slice(status.length).replace(/^[.:\s—–-]+/, ""),
  );
  return { status, notes };
}

export function parseRoadmapProgress(markdown) {
  const tasks = [];
  const headingPattern = /^### (API-\d{3}) — ([^\r\n]+)\r?\n/gm;
  let match;

  while ((match = headingPattern.exec(markdown))) {
    const id = match[1];
    const title = plain(match[2]);
    const bodyStart = match.index + match[0].length;
    const remainder = markdown.slice(bodyStart);
    const nextHeading = remainder.search(/^### API-\d{3} |^## /m);
    const body = nextHeading >= 0 ? remainder.slice(0, nextHeading) : remainder;
    const fields = {};

    for (const line of body.split(/\r?\n/)) {
      const fieldMatch = line.match(/^- \*\*(.+?):\*\* (.*)$/);
      if (fieldMatch) {
        fields[fieldMatch[1].trim().toLowerCase()] = fieldMatch[2];
      }
    }

    const required = [
      "status",
      "objective",
      "scope",
      "dependencies",
      "files likely modified",
      "implementation steps",
      "acceptance criteria",
      "testing instructions",
    ];
    const missing = required.filter((key) => !fields[key]);
    if (missing.length > 0) {
      throw new Error(`${id} is missing task fields: ${missing.join(", ")}`);
    }

    const number = Number(id.slice(4));
    const { status, notes } = parseStatus(fields.status);
    tasks.push({
      id,
      phase: phaseFor(number),
      title,
      status,
      notes,
      dependencies: plain(fields.dependencies),
      objective: plain(fields.objective),
      scope: plain(fields.scope),
      files: plain(fields["files likely modified"]),
      steps: plain(fields["implementation steps"]),
      acceptance: plain(fields["acceptance criteria"]),
      testing: plain(fields["testing instructions"]),
    });
  }

  if (tasks.length === 0) throw new Error("No API-xxx roadmap tasks were found.");
  const ids = new Set();
  for (const task of tasks) {
    if (ids.has(task.id)) throw new Error(`Duplicate roadmap task ${task.id}`);
    ids.add(task.id);
  }
  return tasks;
}

function toRow(task) {
  return [
    task.id,
    task.phase,
    task.title,
    task.status,
    task.dependencies,
    task.objective,
    task.scope,
    task.files,
    task.steps,
    task.acceptance,
    task.testing,
    task.notes,
  ];
}

function countStatuses(tasks) {
  return tasks.reduce((counts, task) => {
    counts[task.status] = (counts[task.status] || 0) + 1;
    return counts;
  }, {});
}

function parseArgs(argv) {
  const args = { apply: false, help: false, timeout: undefined, env: undefined };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--apply") args.apply = true;
    else if (token === "--dry-run") args.apply = false;
    else if (token === "--help" || token === "-h") args.help = true;
    else if (token === "--env") args.env = argv[++index];
    else if (token === "--timeout") args.timeout = Number(argv[++index]);
    else throw new Error(`Unknown option: ${token}`);
  }
  return args;
}

function usage() {
  process.stdout.write(`Sync API_INTEGRATION_PROGRESS.md to the Google Sheet tab "${TAB_TITLE}".

Usage: npm run sheets:roadmap -- [--apply]

  --apply       Create/update the roadmap tab (default is a read-only dry run)
  --dry-run     Preview only
  --env FILE    Alternate env file
  --timeout MS  Google API timeout (default 25000)
  --help        Show this help

The roadmap tab starts at row 1 with a Task ID header, so the existing
"sheets:read --id API-008 --tab \\"${TAB_TITLE}\\"" and
"sheets:set --id API-008 --tab \\"${TAB_TITLE}\\" --status ..." commands work.
`);
}

async function connect(args) {
  const config = loadConfig(args.env ? { envFile: String(args.env) } : undefined);
  if (config.errors.length > 0) {
    throw new Error(`Configuration problem (${config.envPath}):\n  - ${config.errors.join("\n  - ")}`);
  }
  const timeoutMs = Number(args.timeout) > 0 ? Number(args.timeout) : 25000;
  const { accessToken } = await requestAccessToken({
    clientEmail: config.clientEmail,
    privateKey: config.privateKey,
    timeoutMs,
  });
  const client = createSheetsClient({ accessToken, spreadsheetId: config.spreadsheetId, timeoutMs });
  return { config, client };
}

function buildFormatRequests(sheetId, tasks) {
  const fullRange = {
    sheetId,
    startRowIndex: 0,
    endRowIndex: tasks.length + 1,
    startColumnIndex: 0,
    endColumnIndex: HEADERS.length,
  };
  const requests = [
    {
      updateSheetProperties: {
        properties: { sheetId, gridProperties: { rowCount: Math.max(100, tasks.length + 10), columnCount: HEADERS.length, frozenRowCount: 1 } },
        fields: "gridProperties(rowCount,columnCount,frozenRowCount)",
      },
    },
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: HEADERS.length },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.067, green: 0.086, blue: 0.133 },
            textFormat: { bold: true, fontSize: 10, foregroundColor: { red: 0.961, green: 0.62, blue: 0.043 } },
            horizontalAlignment: "CENTER",
            verticalAlignment: "MIDDLE",
            wrapStrategy: "WRAP",
          },
        },
        fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)",
      },
    },
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 1, endRowIndex: tasks.length + 1, startColumnIndex: 0, endColumnIndex: HEADERS.length },
        cell: {
          userEnteredFormat: {
            textFormat: { fontSize: 10, foregroundColor: { red: 0.12, green: 0.14, blue: 0.18 } },
            verticalAlignment: "TOP",
            wrapStrategy: "WRAP",
          },
        },
        fields: "userEnteredFormat(textFormat,verticalAlignment,wrapStrategy)",
      },
    },
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 1, endRowIndex: tasks.length + 1, startColumnIndex: 0, endColumnIndex: 1 },
        cell: { userEnteredFormat: { textFormat: { bold: true, fontSize: 10 } } },
        fields: "userEnteredFormat.textFormat",
      },
    },
    {
      updateDimensionProperties: {
        range: { sheetId, dimension: "COLUMNS", startIndex: 0, endIndex: HEADERS.length },
        properties: { pixelSize: 100 },
        fields: "pixelSize",
      },
    },
  ];

  COLUMN_WIDTHS.forEach((pixelSize, startIndex) => {
    requests.push({
      updateDimensionProperties: {
        range: { sheetId, dimension: "COLUMNS", startIndex, endIndex: startIndex + 1 },
        properties: { pixelSize },
        fields: "pixelSize",
      },
    });
  });

  const charWidth = 6.4;
  tasks.forEach((task, index) => {
    const row = toRow(task);
    const lines = row.map((value, columnIndex) =>
      String(value || "")
        .split(/\r?\n/)
        .reduce((total, part) => total + Math.max(1, Math.ceil(part.length / Math.max(12, COLUMN_WIDTHS[columnIndex] / charWidth))), 0),
    );
    const pixelSize = Math.max(38, Math.min(300, Math.max(...lines) * 13 + 10));
    requests.push({
      updateDimensionProperties: {
        range: { sheetId, dimension: "ROWS", startIndex: index + 1, endIndex: index + 2 },
        properties: { pixelSize },
        fields: "pixelSize",
      },
    });
  });

  const statusStyles = {
    COMPLETED: { bg: [0.851, 0.918, 0.827], fg: [0.106, 0.361, 0.184] },
    REVIEW: { bg: [1, 0.949, 0.8], fg: [0.498, 0.376, 0] },
    BLOCKED: { bg: [0.957, 0.8, 0.8], fg: [0.522, 0.125, 0.047] },
    PENDING: { bg: [0.91, 0.918, 0.929], fg: [0.235, 0.251, 0.267] },
    "IN PROGRESS": { bg: [0.812, 0.906, 1], fg: [0.067, 0.243, 0.494] },
  };

  tasks.forEach((task, index) => {
    const style = statusStyles[task.status];
    requests.push({
      repeatCell: {
        range: { sheetId, startRowIndex: index + 1, endRowIndex: index + 2, startColumnIndex: 3, endColumnIndex: 4 },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: style.bg[0], green: style.bg[1], blue: style.bg[2] },
            textFormat: { bold: true, fontSize: 10, foregroundColor: { red: style.fg[0], green: style.fg[1], blue: style.fg[2] } },
            horizontalAlignment: "CENTER",
            verticalAlignment: "MIDDLE",
          },
        },
        fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)",
      },
    });
  });

  requests.push({ setBasicFilter: { filter: { range: fullRange } } });
  return requests;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usage();
    return;
  }

  const markdown = readFileSync(PROGRESS_PATH, "utf8");
  const tasks = parseRoadmapProgress(markdown);
  const counts = countStatuses(tasks);
  const statusLine = Object.entries(counts)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([status, count]) => `${status}=${count}`)
    .join(", ");

  process.stdout.write(`Roadmap source: API_INTEGRATION_PROGRESS.md (${tasks.length} tasks)\n`);
  process.stdout.write(`Status counts: ${statusLine}\n`);

  const { config, client } = await connect(args);
  process.stdout.write(`Authenticated: ${maskEmail(config.clientEmail)}\n`);
  process.stdout.write(`Spreadsheet: ${config.spreadsheetId}\n`);

  const metadata = await client.metadata();
  let sheet = (metadata.sheets || []).find((entry) => entry.properties?.title === TAB_TITLE);
  process.stdout.write(`Target tab: ${TAB_TITLE} (${sheet ? "exists" : "will be created"})\n`);

  if (!args.apply) {
    process.stdout.write("\nDry run: nothing written. Re-run with --apply to create/update the tab.\n");
    return;
  }

  if (!sheet) {
    const response = await client.batchUpdate([
      {
        addSheet: {
          properties: {
            title: TAB_TITLE,
            index: (metadata.sheets || []).length,
            tabColor: { red: 0.961, green: 0.62, blue: 0.043 },
            gridProperties: { rowCount: Math.max(100, tasks.length + 10), columnCount: HEADERS.length, frozenRowCount: 1 },
          },
        },
      },
    ]);
    const properties = response.replies?.[0]?.addSheet?.properties;
    if (!properties?.sheetId && properties?.sheetId !== 0) {
      throw new Error("Google Sheets did not return the new tab's sheetId.");
    }
    sheet = { properties };
  }

  const sheetId = sheet.properties.sheetId;
  const rows = [HEADERS, ...tasks.map(toRow)];
  const range = `${quoteTitle(TAB_TITLE)}!A1:${columnLetter(HEADERS.length - 1)}${rows.length}`;
  await client.updateValues(range, rows, "RAW");
  await client.batchUpdate(buildFormatRequests(sheetId, tasks));

  process.stdout.write(`Updated ${tasks.length} task rows + header in "${TAB_TITLE}".\n`);
  process.stdout.write(`https://docs.google.com/spreadsheets/d/${config.spreadsheetId}/edit#gid=${sheetId}\n`);
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main().catch((error) => {
    process.stderr.write(`Error: ${error.message}\n`);
    process.exitCode = 1;
  });
}
