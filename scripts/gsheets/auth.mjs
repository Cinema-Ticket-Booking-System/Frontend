import { createSign } from "node:crypto";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const JWT_GRANT = "urn:ietf:params:oauth:grant-type:jwt-bearer";

export const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";

function base64url(input) {
  return Buffer.from(input).toString("base64url");
}

/**
 * Builds the signed JWT assertion for a Google service account.
 * Exported so it can be unit-checked without network access.
 */
export function buildAssertion({
  clientEmail,
  privateKey,
  scope = SHEETS_SCOPE,
  now = Math.floor(Date.now() / 1000),
  lifetimeSeconds = 3600,
}) {
  const header = { alg: "RS256", typ: "JWT" };
  const claims = {
    iss: clientEmail,
    scope,
    aud: TOKEN_URL,
    iat: now,
    exp: now + lifetimeSeconds,
  };

  const signingInput = `${base64url(JSON.stringify(header))}.${base64url(
    JSON.stringify(claims),
  )}`;

  const signer = createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(privateKey);

  return `${signingInput}.${signature.toString("base64url")}`;
}

function explainFailure(status, payload) {
  const error = payload?.error || "";
  const description = payload?.error_description || payload?.error?.message || "";

  if (error === "invalid_grant") {
    return [
      "Google rejected the service-account assertion (invalid_grant).",
      "Check that the private key belongs to the service account email, and that your machine clock is correct.",
      description ? `Google said: ${description}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (status === 403) {
    return [
      "Google returned 403 for token exchange.",
      "Enable the Google Sheets API in the Cloud project that owns the service account.",
      description ? `Google said: ${description}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  return `Token request failed (${status}). ${
    description || error || "Unknown error"
  }`;
}

/**
 * Exchanges a service-account key for an OAuth2 access token.
 */
export async function requestAccessToken({
  clientEmail,
  privateKey,
  scope = SHEETS_SCOPE,
  timeoutMs = 20000,
}) {
  const assertion = buildAssertion({ clientEmail, privateKey, scope });

  let response;
  try {
    response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: JWT_GRANT,
        assertion,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new Error(
      `Unable to reach Google OAuth (${error.message}). Check your network/proxy.`,
      { cause: error },
    );
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(explainFailure(response.status, payload));
  }
  if (!payload.access_token) {
    throw new Error("Google token response did not include an access_token.");
  }

  return {
    accessToken: payload.access_token,
    expiresIn: payload.expires_in || 3600,
  };
}
