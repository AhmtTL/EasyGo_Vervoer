import "./load-env.ts";
import { createBackup } from "./lib/backup.ts";

const folder = await createBackup(
  { service: "postgres", user: "easygo" },
  "easygo",
  process.env.DOCUMENT_ROOT ?? "./storage/documents",
  process.env.BACKUP_TARGET ?? "./backups",
  ".",
);
console.log(`Yedek hazır: ${folder}`);
