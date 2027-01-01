import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { cp, mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";

/** pg araçları sunucuyla aynı sürümde olsun diye Compose konteynerinin içinden çalıştırılır. */
export interface Target {
  service: string;
  user: string;
}

interface Manifest {
  createdAt: string;
  database: string;
  files: Record<string, string>;
}

const DATABASE_NAME = /^[a-z][a-z0-9_]{0,62}$/;

async function exec(target: Target, command: string[], io: { from?: string; to?: string } = {}): Promise<string> {
  const child = spawn("docker", ["compose", "--profile", "test", "exec", "-T", target.service, ...command], {
    stdio: ["pipe", "pipe", "pipe"],
  });
  let output = "";
  let errors = "";
  child.stderr.on("data", (chunk) => (errors += chunk));
  const exit = new Promise<number>((resolve, reject) => child.once("error", reject).once("close", (code) => resolve(code ?? 1)));
  const input = io.from ? pipeline(createReadStream(io.from), child.stdin).catch(() => undefined) : child.stdin.end();
  if (io.to) await pipeline(child.stdout, createWriteStream(io.to, { flags: "wx", mode: 0o600 }));
  else for await (const chunk of child.stdout) output += chunk;
  await input;
  if ((await exit) !== 0) throw new Error(`${command[0]} başarısız: ${errors.trim()}`);
  return output.trim();
}

async function sha256(file: string): Promise<string> {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return hash.digest("hex");
}

async function checksums(directory: string): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name === "manifest.json") continue;
    const file = path.join(entry.parentPath, entry.name);
    result[path.relative(directory, file).split(path.sep).join("/")] = await sha256(file);
  }
  return result;
}

/** Kaynak kod ve git dışındaki yerel belgeler. Yeniden üretilebilen klasörler ve .env sırları girmez. */
async function archiveProject(root: string, file: string): Promise<void> {
  const skip = [".git", "node_modules", ".next", "dist", "coverage", "storage", "backups", "src/generated", ".env"];
  const child = spawn("tar", ["-czf", "-", ...skip.map((name) => `--exclude=./${name}`), "."], {
    cwd: root,
    stdio: ["ignore", "pipe", "inherit"],
  });
  const exit = new Promise<number>((resolve, reject) => child.once("error", reject).once("close", (code) => resolve(code ?? 1)));
  await pipeline(child.stdout, createWriteStream(file, { flags: "wx", mode: 0o600 }));
  if ((await exit) !== 0) throw new Error("Proje arşivi oluşturulamadı");
}

/** Veritabanı dökümünü ve özel belgeleri özetleriyle birlikte yeni bir klasöre yazar. */
export async function createBackup(target: Target, database: string, documentRoot: string, backupRoot: string, projectRoot?: string): Promise<string> {
  const name = `${database}-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  const partial = path.join(backupRoot, `${name}.partial`);
  await mkdir(partial, { recursive: true });
  // Önce veritabanı, sonra dosyalar: dökümdeki her belge kaydının dosyası kopyada bulunur.
  await exec(target, ["pg_dump", "-U", target.user, "-d", database, "-Fc", "--no-owner"], { to: path.join(partial, "database.dump") });
  if (existsSync(documentRoot)) {
    await cp(documentRoot, path.join(partial, "documents"), { recursive: true, filter: (source) => !source.endsWith(".tmp") });
  }
  if (projectRoot) await archiveProject(projectRoot, path.join(partial, "project.tar.gz"));
  const manifest: Manifest = { createdAt: new Date().toISOString(), database, files: await checksums(partial) };
  await writeFile(path.join(partial, "manifest.json"), JSON.stringify(manifest, null, 2));
  const final = path.join(backupRoot, name);
  await rename(partial, final);
  return final;
}

/** Yedeği doğrular ve yeni bir veritabanı ile yeni bir belge klasörüne açar. Var olan hedefe yazmaz. */
export async function restoreBackup(target: Target, backup: string, database: string, documentRoot: string): Promise<void> {
  if (!DATABASE_NAME.test(database)) throw new Error("Geçersiz veritabanı adı (küçük harf, rakam, alt çizgi)");
  if (existsSync(documentRoot)) throw new Error(`Belge klasörü zaten var: ${documentRoot}`);

  const manifest = JSON.parse(await readFile(path.join(backup, "manifest.json"), "utf8")) as Manifest;
  const actual = await checksums(backup);
  const names = new Set([...Object.keys(manifest.files), ...Object.keys(actual)]);
  for (const name of names) {
    if (manifest.files[name] !== actual[name]) throw new Error(`Yedek bozuk veya eksik: ${name}`);
  }

  // createdb mevcut adı reddeder; çalışan veritabanının üzerine geri yükleme yapılamaz.
  await exec(target, ["createdb", "-U", target.user, database]);
  await exec(target, ["pg_restore", "-U", target.user, "-d", database, "--no-owner", "--exit-on-error", "--single-transaction"], {
    from: path.join(backup, "database.dump"),
  });
  if (existsSync(path.join(backup, "documents"))) await cp(path.join(backup, "documents"), documentRoot, { recursive: true });
}
