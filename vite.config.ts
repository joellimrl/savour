import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  base: "./",
  plugins: [
    react(),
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
        globPatterns: ["**/*.{js,css,html,svg,png,webp,woff2,webmanifest}"],
        navigateFallback: "index.html",
      },
    }),
  ],
});
