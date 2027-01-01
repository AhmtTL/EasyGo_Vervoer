import "./load-env.ts";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, rm } from "node:fs/promises";
import path from "node:path";
import { createBackup } from "./lib/backup.ts";

// Push öncesi: yedek al → yalnız bu projenin eski yedek, imaj ve önbellek kayıtlarını sil.
const docker = (...args: string[]) => execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const backupRoot = process.env.BACKUP_TARGET ?? "./backups";
const target = { service: "postgres", user: "easygo" };

docker("compose", "up", "-d", "--wait", "postgres", "mailpit");
const backup = await createBackup(target, "easygo", process.env.DOCUMENT_ROOT ?? "./storage/documents", backupRoot, ".");
console.log(`Yedek alındı: ${backup}`);

// Yeni yedek tamamlanmadan eskiler silinmez. Ada ve manifest'e uymayan dosyalara dokunulmaz.
for (const entry of await readdir(backupRoot, { withFileTypes: true })) {
  const folder = path.join(backupRoot, entry.name);
  const ours = entry.isDirectory() && /^easygo-\d{4}-\d{2}-\d{2}T[\d-]+Z(\.partial)?$/.test(entry.name);
  if (!ours || path.resolve(folder) === path.resolve(backup)) continue;
  if (!entry.name.endsWith(".partial") && !existsSync(path.join(folder, "manifest.json"))) continue;
  await rm(folder, { recursive: true });
  console.log(`Eski yedek silindi: ${entry.name}`);
}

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
