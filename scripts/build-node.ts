import { build } from "esbuild";

// Worker ve seed aynı imajda düz Node.js ile çalışır. Paketler node_modules'ten yüklenir.
await build({
  entryPoints: { worker: "src/worker/main.ts", seed: "prisma/seed.ts" },
  outdir: "dist",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  packages: "external",
  platform: "node",
  target: "node24",
  format: "esm",
  sourcemap: true,
});
