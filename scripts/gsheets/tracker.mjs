const ID_PATTERN = /^(T-\d{1,3}|FIX-\d{1,3}|API-\d{1,3})$/i;

const FIELD_ALIASES = {
  status: ["status"],
  notes: ["notes", "note", "remarks", "target week notes", "week notes"],
  mockReady: ["mock ready", "mockready"],
  apiConnected: ["api connected", "apiconnected"],
  owner: ["teammate", "owner", "assignee"],
  title: ["task title", "title", "issue description", "method endpoint"],
};

export function normalizeHeader(value = "") {
  return String(value)
    .replace(/[`*_]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Removes markdown emphasis/backticks for plain cell comparison. */
export function cleanCell(value = "") {
  return String(value)
    .replace(/`/g, "")
    .replace(/\*\*/g, "")
    .trim();
}

function isSeparatorRow(cells) {
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell.trim()));
}

/** Splits a markdown table row into trimmed cells, honouring \| escapes. */
export function splitTableRow(line) {
  const trimmed = String(line).trim();
  const inner = trimmed.startsWith("|") ? trimmed.slice(1) : trimmed;
  const body = inner.endsWith("|") ? inner.slice(0, -1) : inner;

  const cells = [];
  let current = "";
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index];
    if (char === "\\" && body[index + 1] === "|") {
      current += "|";
      index += 1;
      continue;
    }
    if (char === "|") {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current.trim());
  return cells;
}

function splitRawCells(line) {
  const trimmed = String(line).trim();
  const body = trimmed.slice(1, -1);
  const cells = [];
  let current = "";
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index];
    if (char === "\\" && body[index + 1] === "|") {
      current += "\\|";
      index += 1;
      continue;
    }
    if (char === "|") {
      cells.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current);
  return cells;
}

function joinRawCells(cells) {
  return `|${cells.join("|")}|`;
}

function detectKind(headers) {
  const normalized = headers.map(normalizeHeader);
  if (normalized.includes("task id")) return "task";
  if (normalized.includes("fix id")) return "fix";
  if (normalized.includes("endpoint id")) return "api";
  return null;
}

function resolveFieldIndexes(headers) {
  const normalized = headers.map(normalizeHeader);
  const resolved = { idIndex: -1 };
  for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
    resolved[`${field}Index`] = normalized.findIndex((header) =>
      aliases.includes(header),
    );
  }
  resolved.idIndex = normalized.findIndex((header) =>
    ["task id", "fix id", "endpoint id", "id"].includes(header),
  );
  return resolved;
}

/**
 * Parses docs/TASK_TRACKER.md tables (T-xx, FIX-xx, API-xx) into an addressable index.
 */
export function parseMarkdownTracker(markdown) {
  const lines = String(markdown).split(/\r?\n/);
  const tables = [];
  let current = null;

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    const isRow = line.trim().startsWith("|") && line.trim().endsWith("|");

    if (!isRow) {
      current = null;
      continue;
    }

    const cells = splitTableRow(line);

    if (!current) {
      const kind = detectKind(cells);
      if (!kind) continue;
      current = {
        kind,
        headerLineIndex: lineIndex,
        headers: cells,
        fields: resolveFieldIndexes(cells),
        widths: splitRawCells(line).map((cell) => cell.length),
        rows: [],
      };
      tables.push(current);
      continue;
    }

    if (isSeparatorRow(cells)) continue;

    const id = cells[current.fields.idIndex];
    if (!id || !ID_PATTERN.test(cleanCell(id))) continue;

    current.rows.push({
      id: cleanCell(id).toUpperCase(),
      kind: current.kind,
      lineIndex,
      cells,
      status: current.fields.statusIndex >= 0
        ? cleanCell(cells[current.fields.statusIndex])
        : "",
      notes: current.fields.notesIndex >= 0
        ? cleanCell(cells[current.fields.notesIndex])
        : "",
      mockReady: current.fields.mockReadyIndex >= 0
        ? cleanCell(cells[current.fields.mockReadyIndex])
        : "",
      apiConnected: current.fields.apiConnectedIndex >= 0
        ? cleanCell(cells[current.fields.apiConnectedIndex])
        : "",
    });
  }

  const byId = new Map();
  for (const table of tables) {
    for (const row of table.rows) byId.set(row.id, { ...row, table });
  }

  return { lines, tables, byId };
}

function padCell(value, minimumWidth) {
  const text = ` ${value} `;
  return text.length >= minimumWidth
    ? text
    : text + " ".repeat(minimumWidth - text.length);
}

/**
 * Rewrites selected cells of one markdown row while preserving `\|` escapes.
 * updates: { [columnIndex]: newValue }
 */
export function replaceRowCells(line, updates, widths = []) {
  const rawCells = splitRawCells(line);
  for (const [indexKey, value] of Object.entries(updates)) {
    const index = Number(indexKey);
    if (!Number.isInteger(index) || index < 0 || index >= rawCells.length) continue;
    rawCells[index] = padCell(
      String(value ?? "").replace(/\|/g, "\\|"),
      Math.max(rawCells[index].length, widths[index] || 0),
    );
  }
  return joinRawCells(rawCells);
}

const SHEET_KNOWN_HEADERS = new Set([
  "task id",
  "fix id",
  "endpoint id",
  "id",
  "status",
  "notes",
  "note",
  "mock ready",
  "api connected",
  "teammate",
  "owner",
  "priority",
  "week",
]);

/**
 * Indexes one worksheet's values into { headers, fields, rows, headerRowNumber }.
 * Header detection is name-based so column order can change safely.
 */
export function indexSheetValues(values = []) {
  const scanLimit = Math.min(values.length, 25);
  let headerRowIndex = -1;
  let bestScore = 0;

  for (let rowIndex = 0; rowIndex < scanLimit; rowIndex += 1) {
    const normalized = (values[rowIndex] || []).map((cell) =>
      normalizeHeader(cell),
    );
    if (!normalized.includes("task id") &&
        !normalized.includes("fix id") &&
        !normalized.includes("endpoint id") &&
        !normalized.includes("id")) {
      continue;
    }
    const score = normalized.filter((header) => SHEET_KNOWN_HEADERS.has(header)).length;
    if (score > bestScore) {
      bestScore = score;
      headerRowIndex = rowIndex;
    }
  }

  if (headerRowIndex === -1) {
    return null;
  }

  const headers = (values[headerRowIndex] || []).map((cell) => String(cell ?? ""));
  const fields = resolveFieldIndexes(headers);
  if (fields.idIndex === -1) return null;

  const rows = [];
  const byId = new Map();

  for (let rowIndex = headerRowIndex + 1; rowIndex < values.length; rowIndex += 1) {
    const cells = values[rowIndex] || [];
    const id = cleanCell(cells[fields.idIndex]);
    if (!ID_PATTERN.test(id)) continue;

    const row = {
      id: id.toUpperCase(),
      rowNumber: rowIndex + 1,
      cells,
      status: fields.statusIndex >= 0 ? cleanCell(cells[fields.statusIndex]) : "",
      notes: fields.notesIndex >= 0 ? cleanCell(cells[fields.notesIndex]) : "",
      mockReady: fields.mockReadyIndex >= 0 ? cleanCell(cells[fields.mockReadyIndex]) : "",
      apiConnected: fields.apiConnectedIndex >= 0 ? cleanCell(cells[fields.apiConnectedIndex]) : "",
    };
    rows.push(row);
    byId.set(row.id, row);
  }

  return {
    headerRowNumber: headerRowIndex + 1,
    headers,
    fields,
    rows,
    byId,
  };
}

/** Which sheet columns exist for a given field. */
export function describeSheetFields(index) {
  if (!index) return [];
  const labels = {
    status: "Status",
    notes: "Notes",
    mockReady: "Mock Ready",
    apiConnected: "API Connected",
    owner: "Owner",
    title: "Title",
  };
  return Object.entries(labels)
    .filter(([field]) => index.fields[`${field}Index`] >= 0)
    .map(([field, label]) => ({
      field,
      label,
      columnIndex: index.fields[`${field}Index`],
      header: index.headers[index.fields[`${field}Index`]],
    }));
}

export { ID_PATTERN };
