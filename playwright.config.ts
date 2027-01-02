import { defineConfig } from "@playwright/test";

// Her koşu kendi alıcısını kullanır; Mailpit'teki eski iletiler karışmaz.
process.env.E2E_RUN ??= Date.now().toString(36);
export const ownerState = "test-results/owner.json";
const url = "http://127.0.0.1:47302";

// Üretim derlemesini ayrı portta açar; 47300'deki konteynere dokunmaz. Önce `npm run build` ve `npm run test:services` gerekir.
export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  reporter: [["list"]],
  // 8 GB bellekte üç tarayıcı erişilebilirlik denetiminde yetersiz kalıyor.
  workers: 2,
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
  projects: [
    { name: "giriş", testMatch: "sign-in.setup.ts" },
    { name: "panel", testMatch: "admin.spec.ts", dependencies: ["giriş"], use: { storageState: ownerState } },
    { name: "tarife", testMatch: "fares.spec.ts", dependencies: ["giriş"], use: { storageState: ownerState } },
    // Ekranlar açık taslak ister; yayın akışları bittikten sonra paralel koşar.
    { name: "tarife ekranları", testMatch: "fares-screens.spec.ts", dependencies: ["tarife"], use: { storageState: ownerState } },
    { name: "talepler", testMatch: ["decisions.spec.ts", "payments.spec.ts", "cancellations.spec.ts", "member.spec.ts"], dependencies: ["giriş"], use: { storageState: ownerState } },
    // Bu testler ağ yanıtını taklit eder; çalışan sayfa bunu engellememeli. Çalışanı member.spec dener.
    { name: "site", testMatch: ["site.spec.ts", "booking.spec.ts"], use: { serviceWorkers: "block" } },
    { name: "ortak", testMatch: ["components.spec.ts", "visual.spec.ts"] },
  ],
  webServer: {
    command: "node node_modules/tsx/dist/cli.mjs tests/e2e/server.ts",
    url,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
