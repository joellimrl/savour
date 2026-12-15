import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 2,
  use: { headless: true, baseURL: "http://127.0.0.1:4187/" },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 940 },
      },
    },
    { name: "android", use: devices["Pixel 7"] },
    {
      name: "iphone",
      use: { ...devices["iPhone 15"], viewport: { width: 393, height: 852 } },
    },
  ],
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4187 --strictPort",
    url: "http://127.0.0.1:4187",
    reuseExistingServer: false,
  },
});
