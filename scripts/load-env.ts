import { existsSync } from "node:fs";

// Komut satırı araçları için .env okuması. Tanımlı ortam değişkenleri önceliklidir.
if (existsSync(".env")) process.loadEnvFile(".env");
