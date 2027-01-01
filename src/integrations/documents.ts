import { createHash, randomUUID } from "node:crypto";
import { link, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export interface StoredDocument {
  storageKey: string;
  byteSize: number;
  sha256: string;
}

export interface DocumentStore {
  put(storageKey: string, content: Uint8Array): Promise<StoredDocument>;
  get(storageKey: string): Promise<Buffer>;
}

const KEY = /^[a-z0-9][a-z0-9_-]*(\/[a-z0-9][a-z0-9_-]*)*\.[a-z0-9]{2,5}$/;

/** Özel belge deposu. Klasör web kökünün dışındadır; erişim yetkisi çağıran serviste denetlenir. */
export function createLocalDocumentStore(root: string): DocumentStore {
  const base = path.resolve(root);
  const resolveKey = (key: string) => {
    if (!KEY.test(key)) throw new Error("Geçersiz belge anahtarı");
    return path.join(base, ...key.split("/"));
  };

  return {
    async put(storageKey, content) {
      const target = resolveKey(storageKey);
      await mkdir(path.dirname(target), { recursive: true });
      // Yarım dosya görünmesin ve mevcut belge ezilmesin: geçici dosya, sonra tekil bağ.
      const temporary = `${target}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, content, { flag: "wx", mode: 0o600 });
        await link(temporary, target);
      } finally {
        await rm(temporary, { force: true });
      }
      return { storageKey, byteSize: content.byteLength, sha256: createHash("sha256").update(content).digest("hex") };
    },
    async get(storageKey) {
      return readFile(resolveKey(storageKey));
    },
  };
}
