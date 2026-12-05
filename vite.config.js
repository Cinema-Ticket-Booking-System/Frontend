import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  // Relative base keeps the built bundle portable: it works from a domain root,
  // a sub-path, and a `file://` standalone build (see scripts/inline-dist.mjs).
  base: "./",
  plugins: [
    react(), 
    tailwindcss()
  ],
});
