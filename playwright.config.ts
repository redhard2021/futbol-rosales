import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "**/*.spec.ts",
  use: {
    baseURL: "http://127.0.0.1:4186",
    channel: process.env.CHROME ? "chrome" : undefined,
    viewport: { width: 390, height: 844 },
  },
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4186 --strictPort",
    url: "http://127.0.0.1:4186",
  },
});
