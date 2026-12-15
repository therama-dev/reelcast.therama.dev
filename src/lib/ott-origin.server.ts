const ORIGIN = "reelcast";
const encoder = new TextEncoder();

/**
 * Signs `x-reelcast-origin` for Vercel/SSR server-to-server calls to ott-api.therama.dev.
 * Returns `{}` when OTT_API_ORIGIN_SECRET is unset so unsigned headers are never sent.
 */
export async function reelcastOriginHeaders(method: string, pathname: string): Promise<Record<string, string>> {
  const secret = process.env["OTT_API_ORIGIN_SECRET"]?.trim();
  if (!secret) return {};

  const ts = String(Math.floor(Date.now() / 1000));
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sigBuf = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`${ORIGIN}\n${ts}\n${method.toUpperCase()}\n${pathname}`),
  );
  const sig = Array.from(new Uint8Array(sigBuf), (b) => b.toString(16).padStart(2, "0")).join("");

  return {
    "x-reelcast-origin": ORIGIN,
    "x-reelcast-origin-ts": ts,
    "x-reelcast-origin-sig": sig,
  };
}
