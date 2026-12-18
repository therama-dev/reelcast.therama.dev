import { defineConfig } from "@playwright/test";
export default defineConfig({
  outputDir: "reports/results",
  testDir: "e2e",
  fullyParallel: true,
  workers: 4,
  forbidOnly: !!process.env.CI,
  reporter: [
    ["dot"],
    ["junit", { outputFile: "reports/e2e.xml" }],
    ["html", { outputFolder: "reports/e2e", open: "never" }],
  ],
  use: { trace: "retain-on-failure", screenshot: "only-on-failure", actionTimeout: 6000 },
  projects: ["reelcast", "admin"].flatMap((app, i) =>
    ["desktop", "mobile"].map((size) => ({
      name: app + "-" + size,
      testMatch: app === "admin" ? ["admin.spec.ts", "studio.spec.ts"] : app + ".spec.ts",
      use: {
        baseURL: "http://127.0.0.1:" + (4183 + i),
        viewport: size === "desktop" ? { width: 1440, height: 900 } : { width: 390, height: 844 },
      },
    })),
  ),
  webServer: [
    { command: "node e2e/catalog.mjs", port: 4185 },
    {
      command: "node .output/server/index.mjs",
      env: {
        HOST: "127.0.0.1",
        PORT: "4183",
        OTT_API_BASE_URL: "http://127.0.0.1:4185",
        // Clearly fake; e2e/catalog.mjs checks it on the poll API.
        REELCAST_REACTIONS_SECRET: "e2e-polls-secret-0123456789abcdef0123",
      },
      port: 4183,
    },
    {
      command:
        "vite preview --config apps/admin/vite.config.mts --host 127.0.0.1 --strictPort --port 4184",
      port: 4184,
    },
  ],
});
