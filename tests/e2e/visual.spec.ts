import { createHash } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { expect, test } from "@playwright/test";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import sharp from "sharp";
import { references, unmapped } from "./references";
import { locales, prefer, themes } from "./support";

const SOURCE = path.resolve("docs/figma");
const CACHE = path.resolve("node_modules/.cache/easygo-figma");
const OUT = path.resolve("visual-report");

interface Result {
  name: string;
  frame: string;
  source: string;
  sha256: string;
  reference: string;
  actual: string;
  differing: number;
  ratio: number;
  status: "eşleşti" | "fark var" | "referans bekliyor";
}

async function sha256(file: string) {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return hash.digest("hex");
}

// Karşılaştırma farkları gizlemez ve eşik yükseltmez: tek piksel fark da "fark var" sayılır.
test("onaylı PNG karşılaştırma raporu", async ({ browser }) => {
  test.setTimeout(300_000);
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  await mkdir(CACHE, { recursive: true });

  const hashes = new Map<string, string>();
  for (const file of new Set(references.map((item) => item.file))) {
    const source = path.join(SOURCE, file);
    if (existsSync(source)) hashes.set(file, await sha256(source));
  }
  const cropPath = (item: (typeof references)[number]) => path.join(CACHE, `${hashes.get(item.file)?.slice(0, 16)}-${item.box.join("-")}.png`);
  const missing = references.filter((item) => hashes.has(item.file) && !existsSync(cropPath(item)));
  for (let index = 0; index < missing.length; index += 4) {
    await Promise.all(
      missing.slice(index, index + 4).map((item) => {
        const [left, top, width, height] = item.box;
        return sharp(path.join(SOURCE, item.file), { limitInputPixels: false }).extract({ left, top, width, height }).removeAlpha().png().toFile(cropPath(item));
      }),
    );
  }

  const results: Result[] = [];
  for (const width of [390, 1440]) {
    for (const theme of themes) {
      for (const locale of locales) {
        const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1, timezoneId: "Europe/Amsterdam", locale: "nl-NL", reducedMotion: "reduce" });
        const page = await context.newPage();
        await prefer(page, locale, theme);
        await page.goto("/design-system/referans", { waitUntil: "networkidle" });
        await page.evaluate(() => document.fonts.ready);
        for (const item of references.filter((entry) => entry.theme === theme && entry.locale === locale && (entry.widths ?? [390, 1440]).includes(width))) {
          const name = `${item.specimen}-${locale}-${theme}-${width}`;
          const actualBuffer = await page.locator(`[data-specimen="${item.specimen}"]`).screenshot({ animations: "disabled", caret: "hide" });
          await writeFile(path.join(OUT, `${name}.actual.png`), actualBuffer);
          const actual = PNG.sync.read(actualBuffer);
          const base = { name, frame: item.frame, source: item.file, sha256: hashes.get(item.file) ?? "", reference: `${item.box[2]}×${item.box[3]}`, actual: `${actual.width}×${actual.height}` };
          if (!hashes.has(item.file)) {
            results.push({ ...base, differing: -1, ratio: -1, status: "referans bekliyor" });
            continue;
          }
          const referenceBuffer = await sharp(cropPath(item)).ensureAlpha().png().toBuffer();
          await writeFile(path.join(OUT, `${name}.reference.png`), referenceBuffer);
          const reference = PNG.sync.read(referenceBuffer);
          // Boyut farkı da fark sayılır: küçük olan, ortak tuvalde boş alanla tamamlanır.
          const w = Math.max(actual.width, reference.width);
          const h = Math.max(actual.height, reference.height);
          const pad = (image: PNG) => {
            const canvas = new PNG({ width: w, height: h });
            PNG.bitblt(image, canvas, 0, 0, image.width, image.height, 0, 0);
            return canvas;
          };
          const [a, b, diff] = [pad(actual), pad(reference), new PNG({ width: w, height: h })];
          const differing = pixelmatch(b.data, a.data, diff.data, w, h, { threshold: 0, includeAA: true });
          await writeFile(path.join(OUT, `${name}.diff.png`), PNG.sync.write(diff));
          const same = base.reference === base.actual && differing === 0;
          results.push({ ...base, differing, ratio: differing / (w * h), status: same ? "eşleşti" : "fark var" });
        }
        await context.close();
      }
    }
  }

  const count = (status: Result["status"]) => results.filter((item) => item.status === status).length;
  const summary = { chromium: browser.version(), matched: count("eşleşti"), different: count("fark var"), waiting: count("referans bekliyor"), sizeMismatch: results.filter((item) => item.reference !== item.actual).length, unmapped };
  await writeFile(path.join(OUT, "report.json"), JSON.stringify({ summary, results }, null, 2));
  const rows = results
    .map((item) => `<tr><td>${item.name}<br><small>${item.frame} · ${item.sha256.slice(0, 12)}</small></td><td>${item.status}</td><td>${item.reference}<br>${item.actual}</td><td>${item.differing} (${(item.ratio * 100).toFixed(2)}%)</td>${["reference", "actual", "diff"].map((kind) => `<td><img loading="lazy" src="${item.name}.${kind}.png" alt="${kind}"></td>`).join("")}</tr>`)
    .join("\n");
  await writeFile(
    path.join(OUT, "index.html"),
    `<!doctype html><html lang="tr"><meta charset="utf-8"><title>Görsel karşılaştırma</title><style>body{font:14px system-ui;margin:24px}td,th{border:1px solid #ccc;padding:8px;text-align:left;vertical-align:top}table{border-collapse:collapse}img{max-width:420px}</style><h1>Görsel karşılaştırma</h1><p>Eşleşti: ${summary.matched} · Fark var: ${summary.different} · Referans bekliyor: ${summary.waiting} · Boyutu farklı: ${summary.sizeMismatch}</p><p>PNG kutusu henüz eşlenmeyenler: ${unmapped.join(", ")}</p><table><tr><th>Örnek</th><th>Durum</th><th>PNG / uygulama</th><th>Farklı piksel</th><th>PNG</th><th>Uygulama</th><th>Fark</th></tr>${rows}</table></html>`,
  );
  console.log(JSON.stringify(summary));
  for (const item of results) if (item.reference !== item.actual) console.log(`boyut: ${item.name} ${item.reference} → ${item.actual}`);
  expect(results.length).toBeGreaterThan(0);
});
