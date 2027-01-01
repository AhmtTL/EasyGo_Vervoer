import "./scripts/load-env.ts";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: {
    // `prisma generate` veritabanı istemez; adres yalnız veritabanı komutlarında gerekir.
    url: process.env.DATABASE_URL ?? "",
  },
});
