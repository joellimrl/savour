import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import packageInfo from "./package.json" with { type: "json" };

// A Pages run identifies the published app even between package releases.
const run = process.env.GITHUB_RUN_NUMBER ?? "0";
const attempt = process.env.GITHUB_RUN_ATTEMPT ?? "1";
const release = JSON.stringify({
  version: packageInfo.version,
  build: attempt === "1" ? run : run + "." + attempt,
});
export default defineConfig({
  base: "./",
  define: { __SAVOUR_RELEASE__: release },
  plugins: [
    react(),
    {
      name: "savour-version",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "version.json",
          source: release,
        });
      },
      configureServer(server) {
        server.middlewares.use("/version.json", (_req, res) => {
          res.setHeader("Content-Type", "application/json");
          res.end(release);
        });
      },
    },
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Savour — My recipes",
        short_name: "Savour",
        display: "standalone",
        start_url: "./",
        theme_color: "#154f3c",
        background_color: "#fafaf6",
        icons: [192, 512].map((s) => ({
          src: "icon-" + s + ".png",
          sizes: s + "x" + s,
          type: "image/png",
          purpose: "any maskable",
        })),
      },
      workbox: {
        globPatterns: [
          "**/*.{js,css,html,svg,png,webp,woff2,webmanifest}",
          "version.json",
        ],
        navigateFallback: "index.html",
      },
    }),
  ],
});
