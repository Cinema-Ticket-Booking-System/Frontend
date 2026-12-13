const API_BASE = "https://sheets.googleapis.com/v4/spreadsheets";

/** Quotes a sheet title for A1 notation: My Tab -> 'My Tab' */
export function quoteTitle(title) {
  return `'${String(title).replace(/'/g, "''")}'`;
}

export function toRange(title, a1 = "A1:AZ500") {
  return `${quoteTitle(title)}!${a1}`;
}

function explainStatus(status, path, payload) {
  const message = payload?.error?.message || "Unknown Google Sheets error";

  if (status === 403) {
    return [
      `Sheets API returned 403 for ${path}.`,
      "Share the spreadsheet with the service-account email as Editor,",
      "and make sure the Google Sheets API is enabled for its Cloud project.",
      `Google said: ${message}`,
    ].join("\n");
  }
  if (status === 404) {
    return [
      `Sheets API returned 404 for ${path}.`,
      "Check GOOGLE_SPREADSHEET_ID and that the spreadsheet still exists.",
      `Google said: ${message}`,
    ].join("\n");
  }
  if (status === 401) {
    return `Sheets API rejected the access token (401). Google said: ${message}`;
  }
  return `Sheets API error ${status} for ${path}: ${message}`;
}

export function createSheetsClient({
  accessToken,
  spreadsheetId,
  timeoutMs = 25000,
}) {
  if (!accessToken) throw new Error("createSheetsClient requires an accessToken.");
  if (!spreadsheetId) throw new Error("createSheetsClient requires a spreadsheetId.");

  async function request(method, path, { searchParams, body } = {}) {
    const url = new URL(`${API_BASE}${path}`);
    for (const [key, value] of searchParams || []) {
      if (value === undefined || value === null || value === "") continue;
      url.searchParams.append(key, String(value));
    }

    let response;
    try {
      response = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new Error(`Network error calling ${url.pathname}: ${error.message}`, {
        cause: error,
      });
    }

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(explainStatus(response.status, url.pathname, payload));
    }
    return payload;
  }

  return {
    /** Spreadsheet title + sheet (tab) metadata. */
    metadata() {
      return request("GET", `/${spreadsheetId}`, {
        searchParams: [
          ["fields", "properties.title,sheets.properties(sheetId,title,index,gridProperties)"],
        ],
      });
    },

    getValues(title, a1) {
      return request("GET", `/${spreadsheetId}/values/${encodeURIComponent(toRange(title, a1))}`, {
        searchParams: [["valueRenderOption", "UNFORMATTED_VALUE"]],
      });
    },

    async batchGetValues(ranges) {
      const params = [
        ["valueRenderOption", "UNFORMATTED_VALUE"],
        ...ranges.map((range) => ["ranges", range]),
      ];
      const payload = await request("GET", `/${spreadsheetId}/values:batchGet`, {
        searchParams: params,
      });
      return payload.valueRanges || [];
    },

    /** PUT values into a range. values is a 2D array. */
    updateValues(range, values, valueInputOption = "RAW") {
      return request(
        "PUT",
        `/${spreadsheetId}/values/${encodeURIComponent(range)}`,
        {
          searchParams: [["valueInputOption", valueInputOption]],
          body: { range, majorDimension: "ROWS", values },
        },
      );
    },

    /** PUT several ranges in one call: [{ range, values }] */
    batchUpdateValues(data, valueInputOption = "RAW") {
      return request("POST", `/${spreadsheetId}/values:batchUpdate`, {
        body: {
          valueInputOption,
          data: data.map(({ range, values }) => ({
            range,
            majorDimension: "ROWS",
            values,
          })),
        },
      });
    },

    appendValues(range, values, valueInputOption = "RAW") {
      return request(
        "POST",
        `/${spreadsheetId}/values/${encodeURIComponent(range)}:append`,
        {
          searchParams: [
            ["valueInputOption", valueInputOption],
            ["insertDataOption", "INSERT_ROWS"],
          ],
          body: { values },
        },
      );
    },

    /** Structural sheet changes (add tab, resize, format). */
    batchUpdate(requests) {
      return request("POST", `/${spreadsheetId}:batchUpdate`, {
        body: { requests },
      });
    },
  };
}

/** Converts a 0-based column index to an A1 column letter (0 -> A, 27 -> AB). */
export function columnLetter(index) {
  let value = Math.max(0, Number(index) || 0) + 1;
  let letters = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    value = Math.floor((value - 1) / 26);
  }
  return letters;
}
