import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));

/**
 * Minimal .env reader: supports `KEY=value`, `KEY="value"` (with \n escapes),
 * `KEY='value'`, comments and blank lines. No dependency on dotenv.
 */
export function parseEnv(content = "") {
  const result = {};
  for (const rawLine of String(content).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator === -1) continue;

    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();

    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1).replace(/\\n/g, "\n").replace(/\\"/g, '"');
    } else if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

function normalizePrivateKey(raw = "") {
  return String(raw)
    .replace(/\r\n/g, "\n")
    .replace(/\\n/g, "\n")
    .trim();
}

/**
 * Resolves Google service-account credentials from either
 * GOOGLE_APPLICATION_CREDENTIALS (JSON file) or the split env variables.
 * process.env always wins over the .env file so CI can inject secrets.
 */
export function loadConfig({ envFile = ".env" } = {}) {
  const envPath = path.isAbsolute(envFile) ? envFile : path.join(ROOT, envFile);
  const fileEnv = existsSync(envPath)
    ? parseEnv(readFileSync(envPath, "utf8"))
    : {};

  const read = (key) => {
    const fromProcess = process.env[key];
    if (fromProcess !== undefined && fromProcess !== "") return fromProcess;
    return fileEnv[key];
  };

  const errors = [];
  if (!existsSync(envPath)) {
    errors.push(`Env file not found: ${envPath}`);
  }

  const spreadsheetId = String(read("GOOGLE_SPREADSHEET_ID") || "").trim();
  if (!spreadsheetId) errors.push("GOOGLE_SPREADSHEET_ID is not set.");

  let clientEmail = String(read("GOOGLE_SERVICE_ACCOUNT_EMAIL") || "").trim();
  let privateKey = normalizePrivateKey(read("GOOGLE_PRIVATE_KEY"));

  const credentialsFile = String(read("GOOGLE_APPLICATION_CREDENTIALS") || "").trim();
  if ((!clientEmail || !privateKey) && credentialsFile) {
    const resolved = path.isAbsolute(credentialsFile)
      ? credentialsFile
      : path.join(ROOT, credentialsFile);
    if (!existsSync(resolved)) {
      errors.push(`GOOGLE_APPLICATION_CREDENTIALS file not found: ${resolved}`);
    } else {
      try {
        const json = JSON.parse(readFileSync(resolved, "utf8"));
        clientEmail = clientEmail || String(json.client_email || "").trim();
        privateKey = privateKey || normalizePrivateKey(json.private_key);
      } catch (error) {
        errors.push(`Unable to parse ${resolved}: ${error.message}`);
      }
    }
  }

  if (!clientEmail) errors.push("GOOGLE_SERVICE_ACCOUNT_EMAIL is not set.");
  if (!privateKey) {
    errors.push("GOOGLE_PRIVATE_KEY is not set.");
  } else if (!privateKey.includes("BEGIN PRIVATE KEY")) {
    errors.push(
      'GOOGLE_PRIVATE_KEY looks malformed: expected the "BEGIN PRIVATE KEY" PEM header.',
    );
  }

  return {
    envPath,
    spreadsheetId,
    clientEmail,
    privateKey,
    errors,
  };
}

/** Last 4 chars of the service account, safe to log. */
export function maskEmail(email = "") {
  const [name, domain] = String(email).split("@");
  if (!domain) return email ? "***" : "";
  const head = name.slice(0, Math.min(6, name.length));
  return `${head}***@${domain}`;
}
