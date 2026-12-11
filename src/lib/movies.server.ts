const BASE = process.env.OTT_API_BASE_URL?.replace(/\/+$/, "") || "https://ott-api.therama.dev";
// Give up on a hung API so pages show their fallback instead of loading forever.
const TIMEOUT_MS = 15_000;

export async function apiGet<T>(path: string, headers: Record<string, string> = {}, timeoutMs = TIMEOUT_MS): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { accept: "application/json", ...headers },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`ott-api ${path} -> HTTP ${res.status}`);
  return (await res.json()) as T;
}
