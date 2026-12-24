import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "VITE_");
  // `npm run dev` proxies /api to the local Spring backend so auth cookies and
  // CSRF tokens stay same-origin (the backend disallows credentialed CORS).
  const proxyTarget =
    globalThis.process?.env?.VITE_API_PROXY_TARGET ||
    env.VITE_API_PROXY_TARGET ||
    "http://localhost:8080";

  // The backend's CORS allow-list only names :5173, and it rejects any request
  // whose Origin is unknown ("Invalid CORS request"). Dropping the browser Origin
  // makes the proxied call same-origin, which is exactly what the proxy emulates.
  const apiProxy = {
    target: proxyTarget,
    changeOrigin: true,
    configure: (proxy) => {
      proxy.on("proxyReq", (proxyReq) => {
        proxyReq.removeHeader("origin");
        proxyReq.removeHeader("referer");
      });
    },
  };

  return {
    // Relative base keeps the built bundle portable: it works from a domain root,
    // a sub-path, and a `file://` standalone build (see scripts/inline-dist.mjs).
    base: "./",
    plugins: [react(), tailwindcss()],
    server: {
      proxy: { "/api": apiProxy },
    },
    preview: {
      proxy: { "/api": apiProxy },
    },
  };
});
