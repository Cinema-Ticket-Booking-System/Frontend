import fs from "node:fs";
import path from "node:path";

/**
 * Inlines the built JS/CSS into dist/index.html.
 *
 * Browsers block `type="module"` script *fetches* from `file://` (CORS origin
 * `null`), so a plain Vite build only works behind an HTTP server. Inlining the
 * single bundle as an inline module script removes that fetch, which lets
 * `dist/index.html` run when opened directly. `npm run preview` keeps working
 * unchanged.
 */
const distDir = path.resolve("dist");
const htmlPath = path.join(distDir, "index.html");

if (!fs.existsSync(htmlPath)) {
  console.error("[inline-dist] dist/index.html not found — run `vite build` first.");
  process.exit(1);
}

let html = fs.readFileSync(htmlPath, "utf8");
const inlined = { css: [], js: [] };
const skipped = [];

function resolveAsset(url) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith("//")) return null;
  const relative = url.replace(/^\.?\//, "").split("?")[0];
  const filePath = path.resolve(distDir, relative);
  if (!filePath.startsWith(distDir) || !fs.existsSync(filePath)) return null;
  return filePath;
}

function escapeStyle(css) {
  return css.replace(/<\/style/gi, "<\\/style");
}

function escapeScript(js) {
  return js
    .replace(/<\/script/gi, "<\\/script")
    .replace(/<!--/g, "<\\!--");
}

// 1. Inline stylesheets, including the Google Fonts link (leave remote URLs alone).
html = html.replace(/<link\b[^>]*href="([^"]+\.css)"[^>]*>/gi, (match, href) => {
  const filePath = resolveAsset(href);
  if (!filePath) return match;
  const css = escapeStyle(fs.readFileSync(filePath, "utf8"));
  inlined.css.push(path.relative(distDir, filePath));
  return `<style>${css}</style>`;
});

// 2. Drop module preload hints — they point at files we are about to inline.
html = html.replace(/[ \t]*<link\b[^>]*rel="modulepreload"[^>]*>\s*/gi, "");

// 3. Inline the bundle and keep `type="module"` (inline modules execute on file://).
html = html.replace(
  /<script\b([^>]*?)\bsrc="([^"]+\.js)"([^>]*)><\/script>/gi,
  (match, before, src, after) => {
    const filePath = resolveAsset(src);
    if (!filePath) return match;
    const js = escapeScript(fs.readFileSync(filePath, "utf8"));
    const attributes = `${before} ${after}`
      .replace(/\bcrossorigin\b/gi, "")
      .replace(/\bsrc="[^"]*"/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    inlined.js.push(path.relative(distDir, filePath));
    return `<script${attributes ? ` ${attributes}` : ""}>${js}</script>`;
  },
);

// 4. Warn about any remaining local asset references that would need a server.
const leftover = html.match(/(?:src|href)="\.?\/?assets\/[^"]+"/gi) || [];
if (leftover.length > 0) {
  skipped.push(...leftover);
}

fs.writeFileSync(htmlPath, html, "utf8");

// 5. Remove the now-unused hashed bundles so the folder is unambiguous.
for (const relative of [...inlined.css, ...inlined.js]) {
  fs.rmSync(path.join(distDir, relative), { force: true });
}
const assetsDir = path.join(distDir, "assets");
if (fs.existsSync(assetsDir) && fs.readdirSync(assetsDir).length === 0) {
  fs.rmdirSync(assetsDir);
}

const sizeKb = (Buffer.byteLength(html, "utf8") / 1024).toFixed(1);
console.log(
  `[inline-dist] dist/index.html is now standalone (${sizeKb} kB) — ` +
    `${inlined.js.length} script(s) + ${inlined.css.length} stylesheet(s) inlined.`,
);
if (skipped.length > 0) {
  console.warn(
    `[inline-dist] ${skipped.length} external asset reference(s) remain: ${skipped.join(", ")}`,
  );
}
