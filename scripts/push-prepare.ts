import "./load-env.ts";
import { execFileSync } from "node:child_process";
import { createBackup } from "./lib/backup.ts";

// Push öncesi: yedek al → yalnız bu projenin eski Docker imaj ve önbellek kayıtlarını sil. Eski yedekler korunur.
const docker = (...args: string[]) => execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const backupRoot = process.env.BACKUP_TARGET ?? "./backups";
const target = { service: "postgres", user: "easygo" };

docker("compose", "up", "-d", "--wait", "postgres", "mailpit");
const backup = await createBackup(target, "easygo", process.env.DOCUMENT_ROOT ?? "./storage/documents", backupRoot, ".");
console.log(`Yedek alındı: ${backup}`);

const images = docker("image", "prune", "-f", "--filter", "label=project=easygo-vervoer");
console.log(`Eski imajlar: ${images.trim().split("\n").at(-1)}`);

// Son bir saatte kullanılmamış ve adımı easygo işareti taşıyan önbellek kayıtları.
const records = docker("buildx", "du", "--verbose", "--filter", "until=1h").split(/\n\s*\n/);
let removed = 0;
for (const record of records) {
  const id = record.match(/^ID:\s+(\S+)/m)?.[1];
  if (!id || !/^Description:.*easygo/im.test(record)) continue;
  docker("buildx", "prune", "-f", "--filter", `id=${id}`);
  removed += 1;
}
console.log(`Eski derleme önbelleği: ${removed} kayıt silindi.`);
