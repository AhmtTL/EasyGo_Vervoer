// Eksik veya ortama uymayan ayarla web süreci hizmete başlamaz.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") (await import("@/server/require-env")).requireEnv();
}
