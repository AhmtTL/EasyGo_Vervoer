import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

// Klasörü Docker yerine kullanıcı oluşturur; aksi halde Linux'ta root sahipliğinde kalır.
mkdirSync("storage/documents", { recursive: true });

// .env varsa dokunmaz: veritabanı parolası ilk volume kurulumunda sabitlenir.
if (existsSync(".env")) {
  console.log(".env zaten var, değiştirilmedi.");
} else {
  const password = randomBytes(24).toString("hex");
  const content = readFileSync(".env.example", "utf8")
    .replace(/^POSTGRES_PASSWORD=$/m, `POSTGRES_PASSWORD=${password}`)
    .replace("${POSTGRES_PASSWORD}", password)
    .replace(/^BETTER_AUTH_SECRET=$/m, `BETTER_AUTH_SECRET=${randomBytes(32).toString("base64url")}`);
  writeFileSync(".env", content, { flag: "wx", mode: 0o600 });
  console.log(".env oluşturuldu, yerel sırlar rastgele üretildi.");
}
