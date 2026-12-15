import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { reelcastOriginHeaders } from "@/lib/ott-origin.server";
import { reactionSurface, reactionType } from "@/lib/reactions";

const COOKIE = "reelcast_reaction";
const COOKIE_AGE = 365 * 24 * 60 * 60;
const BASE = process.env["OTT_API_BASE_URL"]?.replace(/\/+$/, "") || "https://ott-api.therama.dev";
const headers = { "Cache-Control": "private, no-store" };

const inputSchema = z.discriminatedUnion("operation", [
  z.strictObject({ operation: z.literal("session") }),
  z.strictObject({ operation: z.literal("summary"), ids: z.array(z.guid()).min(1).max(50) }),
  z.strictObject({
    operation: z.literal("save"),
    id: z.guid(),
    reaction: reactionType.nullable(),
    surface: reactionSurface,
  }),
]);

const encode = (value: string) => new TextEncoder().encode(value);
const hex = (value: Uint8Array) =>
  Array.from(value, (byte) => byte.toString(16).padStart(2, "0")).join("");

function error(status: number, message: string) {
  return Response.json({ error: message }, { status, headers });
}

function sign(key: CryptoKey, value: string) {
  return crypto.subtle.sign("HMAC", key, encode(value));
}

async function readSession(request: Request, signingKey: CryptoKey) {
  const cookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((piece) => piece.trim())
    .find((piece) => piece.startsWith(COOKIE + "="))
    ?.slice(COOKIE.length + 1);

  const entry = cookie?.match(/^([a-f0-9]{64})\.(\d{10})\.([a-f0-9]{64})$/);
  const [, id, timestamp, signature] = entry ?? [];
  if (!id || !timestamp || !signature) return null;
  const age = Math.floor(Date.now() / 1000) - Number(timestamp);
  if (age < 0 || age >= COOKIE_AGE) return null;
  const bytes = Uint8Array.from(signature.match(/../g) ?? [], (byte) => parseInt(byte, 16));
  const valid = await crypto.subtle.verify(
    "HMAC",
    signingKey,
    bytes,
    encode(`cookie:${id}.${timestamp}`),
  );
  return valid ? id : null;
}

async function forward(secret: string, endpoint: string, payload: unknown) {
  const originHeaders = await reelcastOriginHeaders("POST", `/api/v1/reactions/${endpoint}`);
  return fetch(`${BASE}/api/v1/reactions/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}`, ...originHeaders },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(6500),
  });
}

function relay(upstream: Response) {
  if (upstream.status >= 500) return error(503, "Reactions are temporarily unavailable.");
  const result = new Headers(headers);
  const retry = upstream.headers.get("retry-after");
  if (retry) result.set("Retry-After", retry);
  const type = upstream.headers.get("content-type");
  if (type?.includes("application/json")) {
    result.set("Content-Type", "application/json");
    return new Response(upstream.body, { status: upstream.status, headers: result });
  }
  return error(upstream.ok ? 502 : upstream.status, "Reactions are unavailable.");
}

async function handle(request: Request) {
  const secret = process.env["REELCAST_REACTIONS_SECRET"] ?? "";
  if (secret.length < 32 || /\s/.test(secret)) return error(404, "Reactions are unavailable.");
  const url = new URL(request.url);
  const fetchSite = request.headers.get("sec-fetch-site");
  if (request.headers.get("origin") !== url.origin || (fetchSite && fetchSite !== "same-origin")) {
    return error(403, "Invalid request origin.");
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return error(415, "Expected JSON.");
  }
  if (Number(request.headers.get("content-length")) > 8192) {
    return error(413, "Reaction request is too large.");
  }

  let raw: unknown;
  try {
    const text = await request.text();
    if (text.length > 8192) return error(413, "Reaction request is too large.");
    raw = JSON.parse(text);
  } catch {
    return error(400, "Invalid JSON.");
  }
  const input = inputSchema.safeParse(raw);
  if (!input.success) return error(400, "Invalid reaction request.");

  try {
    const signingKey = await crypto.subtle.importKey(
      "raw",
      encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign", "verify"],
    );
    const id = await readSession(request, signingKey);
    const actorKey = id ? hex(new Uint8Array(await sign(signingKey, `actor:${id}`))) : undefined;
    if (input.data.operation === "summary") {
      return relay(await forward(secret, "summary", { ids: input.data.ids, actorKey }));
    }

    // Use platform-provided client IPs. The API only receives a short-lived, keyed bucket.
    const trustedIp = process.env["VERCEL"]
      ? request.headers.get("x-vercel-forwarded-for")
      : request.headers.get("cf-connecting-ip");
    const networkKey = trustedIp
      ? hex(
          new Uint8Array(
            await sign(signingKey, `network:${Math.floor(Date.now() / 60_000)}:${trustedIp}`),
          ),
        )
      : undefined;

    if (input.data.operation === "session") {
      if (id) return new Response(null, { status: 204, headers });
      const upstream = await forward(secret, "session", { networkKey });
      if (upstream.status !== 204) return relay(upstream);

      const token = `${hex(crypto.getRandomValues(new Uint8Array(32)))}.${Math.floor(Date.now() / 1000)}`;
      const signature = hex(new Uint8Array(await sign(signingKey, `cookie:${token}`)));
      const secure = url.protocol === "https:" ? "; Secure" : "";
      return new Response(null, {
        status: 204,
        headers: {
          ...headers,
          "Set-Cookie": `${COOKIE}=${token}.${signature}; Path=/api/reactions; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_AGE}${secure}`,
        },
      });
    }

    if (!actorKey) return error(409, "Reaction session required.");
    return relay(
      await forward(secret, "save", {
        id: input.data.id,
        actorKey,
        networkKey,
        reaction: input.data.reaction,
        surface: input.data.surface,
      }),
    );
  } catch {
    return error(503, "Reactions are temporarily unavailable.");
  }
}

export const Route = createFileRoute("/api/reactions")({
  server: { handlers: { POST: ({ request }) => handle(request) } },
});
