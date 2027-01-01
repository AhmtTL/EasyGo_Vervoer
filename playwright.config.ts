import { defineConfig } from "@playwright/test";

const url = "http://127.0.0.1:47302";

// Üretim derlemesini ayrı portta açar; 47300'deki konteynere dokunmaz. Önce `npm run build` gerekir.
export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  reporter: [["list"]],
  workers: 4,
  fullyParallel: true,
  retries: 0,
  timeout: 60_000,
  use: {
    baseURL: url,
    // Tarayıcı bilerek başka saat dilimindedir; ekrandaki saatler yine Amsterdam saati olmalıdır.
    timezoneId: "America/New_York",
    locale: "nl-NL",
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: "node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 47302",
    url,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
