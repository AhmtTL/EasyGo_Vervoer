import { getEnv } from "@/server/env";

/** Next.js başlangıç kancasındaki hatadan sonra süreci açık tutar; geçersiz ayarda açıkça kapatılır. */
export function requireEnv(): void {
  try {
    getEnv();
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
}
