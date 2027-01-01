import "./load-env.ts";
import { restoreBackup } from "./lib/backup.ts";

const [backup, database] = process.argv.slice(2);
if (!backup || !database) {
  console.error("Kullanım: npm run db:restore -- <yedek klasörü> <yeni veritabanı adı>");
  process.exit(1);
}
const documents = `./storage/restored-${database}`;
await restoreBackup({ service: "postgres", user: "easygo" }, backup, database, documents);
console.log(`Geri yüklendi. Veritabanı: ${database}, belgeler: ${documents}`);
