import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createLocalDocumentStore } from "@/integrations/documents";

let root: string;
beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "easygo-documents-"));
});
afterAll(() => rm(root, { recursive: true, force: true }));

it("belgeyi saklar, okur ve mevcut belgenin üzerine yazmaz", async () => {
  const store = createLocalDocumentStore(root);
  const saved = await store.put("invoices/2027-0001.pdf", Buffer.from("bir"));
  expect(saved).toMatchObject({ byteSize: 3, sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
  await expect(store.put("invoices/2027-0001.pdf", Buffer.from("iki"))).rejects.toMatchObject({ code: "EEXIST" });
  expect((await store.get("invoices/2027-0001.pdf")).toString()).toBe("bir");
  expect(await readdir(path.join(root, "invoices"))).toEqual(["2027-0001.pdf"]);
});

it.each(["../x.pdf", "a/../../x.pdf", "/etc/x.pdf", "C:/x.pdf", "a\\b.pdf", "a//b.pdf", ".env", "x"])("%s anahtarını reddeder", async (key) => {
  await expect(createLocalDocumentStore(root).get(key)).rejects.toThrow("Geçersiz belge anahtarı");
});
