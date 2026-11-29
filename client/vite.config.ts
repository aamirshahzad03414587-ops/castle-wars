import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, rootDir, ""), ...process.env };
  if (mode === "production" && env.VITE_USE_EMULATORS !== "false") {
    throw new Error("Production builds need VITE_USE_EMULATORS=false. Copy client/.env.production.example to client/.env.production and fill it in.");
  }
  if (mode === "production" && !env.VITE_FIREBASE_PROJECT_ID) {
    throw new Error("Set VITE_FIREBASE_PROJECT_ID. See client/.env.production.example.");
  }
  if (mode === "production" && !env.VITE_API_BASE_URL) {
    throw new Error("Set VITE_API_BASE_URL to the Render service URL. See client/.env.production.example.");
  }
  return {
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@castle-wars/shared": path.resolve(rootDir, "../shared/src/index.ts"),
    },
  },
  server: {
    host: "0.0.0.0",
    port: 43123,
    strictPort: true,
  },
};
});
