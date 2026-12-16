import { reelcastOriginHeaders } from "@/lib/ott-origin.server";

const BASE = process.env["OTT_API_BASE_URL"]?.replace(/\/+$/, "") || "https://ott-api.therama.dev";
const TOKEN = /^[A-Za-z0-9_-]{16,256}$/;

export function isDigestToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN.test(value);
}

/**
 * Forwards a digest link action to the backend as JSON. Email link tokens are never logged.
 * Returns the backend's JSON and status, or a 502 when the backend cannot be reached.
 */
export async function forwardDigest(
  method: "GET" | "POST",
  backendPath: string,
  body?: Record<string, unknown>,
): Promise<Response> {
  const pathname = backendPath.split("?")[0] ?? backendPath;
  try {
    const upstream = await fetch(BASE + backendPath, {
      method,
      headers: {
        accept: "application/json",
        ...(body ? { "content-type": "application/json" } : {}),
        ...(await reelcastOriginHeaders(method, pathname)),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(10_000),
    });
    const data = await upstream.json().catch(() => null);
    if (!data) {
      return Response.json(
        { error: "The digest service returned an unexpected reply." },
        { status: 502 },
      );
    }
    return Response.json(data, {
      status: upstream.status,
      headers: { "cache-control": "no-store" },
    });
  } catch {
    return Response.json(
      { error: "Unable to reach the digest service right now. Please try again shortly." },
      { status: 502 },
    );
  }
}

export interface DigestActionBody {
  token?: unknown;
  frequencies?: unknown;
  reason?: unknown;
}

export async function readJson(request: Request): Promise<DigestActionBody | null> {
  try {
    const body = (await request.json()) as unknown;
    return body && typeof body === "object" && !Array.isArray(body)
      ? (body as DigestActionBody)
      : null;
  } catch {
    return null;
  }
}
