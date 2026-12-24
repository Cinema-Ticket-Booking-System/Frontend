const ENV = import.meta.env ?? {};
const API_BASE = String(ENV.VITE_API_BASE_URL || "/api/v1").replace(/\/+$/, "");
const API_ORIGIN = String(ENV.VITE_API_PROXY_TARGET || "").replace(/\/+$/, "");

function resolveHealthUrl() {
  // Relative base (/api/v1) must stay same-origin so the Vercel rewrite / Vite proxy forwards it (no CORS).
  if (/^https?:\/\//i.test(API_BASE)) return API_BASE + "/health";
  if (typeof window !== "undefined") return window.location.origin + API_BASE + "/health";
  if (API_ORIGIN) return API_ORIGIN + API_BASE + "/health";
  return "/api/v1/health";
}
const HEALTH_URL = resolveHealthUrl();
const INTERVAL_MS = 5 * 60 * 1000;
const RETRY_MS = 30 * 1000;

let timerId = null;
let lastPingAt = 0;

function firePing() {
  return fetch(HEALTH_URL, { method: "GET", cache: "no-store" }).then((r) => {
    if (!r.ok) throw new Error("health " + r.status);
    return r;
  });
}

export function pingBackend() {
  lastPingAt = Date.now();
  return firePing().catch(() => {
    setTimeout(() => { firePing().catch(() => {}); }, RETRY_MS);
  });
}

function maybePing() {
  if (Date.now() - lastPingAt >= INTERVAL_MS) pingBackend();
}

function onVisibilityChange() {
  if (document.visibilityState === "visible") maybePing();
}

function onWindowFocus() {
  maybePing();
}

export function startKeepAlive() {
  if (timerId) return;
  pingBackend();
  timerId = setInterval(() => {
    pingBackend();
  }, INTERVAL_MS);
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("focus", onWindowFocus);
}

export function stopKeepAlive() {
  if (timerId) clearInterval(timerId);
  timerId = null;
  document.removeEventListener("visibilitychange", onVisibilityChange);
  window.removeEventListener("focus", onWindowFocus);
}
