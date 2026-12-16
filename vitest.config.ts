import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    testTimeout: 15000,
    maxWorkers: 2,
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}", "apps/admin/src/**/*.{test,spec}.{ts,tsx}"],
    coverage: {
      // Floors, about one point under the 16 Dec 2026 baseline. Raise them as coverage grows.
      thresholds: { statements: 57, branches: 47, functions: 52, lines: 59 },
    },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
