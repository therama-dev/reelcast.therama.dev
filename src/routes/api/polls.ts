import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { awardSummary, getAward, getPoll, isClosed, pollResults } from "@/lib/polls";

// Votes live in a separate store (workers/polls). This route keeps its address and secret on the server,
// gives each browser a signed, random voter cookie, and forwards only keyed hashes. Votes are final:
// a second vote in the same poll gets 409 with the first pick, and a closed poll gets 410.
const COOKIE = "reelcast_poll";
const COOKIE_AGE = 365 * 24 * 60 * 60;
const headers = { "Cache-Control": "private, no-store" };

const voteSchema = z.strictObject({
  poll: z.string().min(1).max(120),
  option: z.string().min(1).max(120),
});

const encode = (value: string) => new TextEncoder().encode(value);
const hex = (value: Uint8Array) =>
  Array.from(value, (byte) => byte.toString(16).padStart(2, "0")).join("");

function error(status: number, message: string, extra?: HeadersInit) {
  return Response.json({ error: message }, { status, headers: { ...headers, ...extra } });
}

function config() {
  const secret = process.env["POLLS_SECRET"] ?? "";
  const base = process.env["POLLS_API_URL"]?.replace(/\/+$/, "") ?? "";
  if (secret.length < 32 || /\s/.test(secret) || !/^https:\/\//.test(base)) return null;
  return { secret, base };
}

async function hmacKey(secret: string) {
  return crypto.subtle.importKey("raw", encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

async function sign(key: CryptoKey, value: string) {
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, encode(value))));
}

async function readVoter(request: Request, key: CryptoKey) {
  const cookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((piece) => piece.trim())
    .find((piece) => piece.startsWith(COOKIE + "="))
    ?.slice(COOKIE.length + 1);
  const [, id, timestamp, signature] =
    cookie?.match(/^([a-f0-9]{64})\.(\d{10})\.([a-f0-9]{64})$/) ?? [];
  if (!id || !timestamp || !signature) return null;
  const age = Math.floor(Date.now() / 1000) - Number(timestamp);
  if (age < 0 || age >= COOKIE_AGE) return null;
  const bytes = Uint8Array.from(signature.match(/../g) ?? [], (byte) => parseInt(byte, 16));
  const valid = await crypto.subtle.verify("HMAC", key, bytes, encode(`cookie:${id}.${timestamp}`));
  return valid ? id : null;
}

type Endpoint = "results" | "vote" | "summary";

async function store(base: string, secret: string, endpoint: Endpoint, payload: unknown) {
  const upstream = await fetch(`${base}/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(6500),
  });
  if (upstream.status === 429) {
    return error(429, "Too many votes from your network. Try again in a minute.", {
      "Retry-After": upstream.headers.get("retry-after") ?? "60",
    });
  }
  // Already voted (409) or voting closed (410): the store sends the results with its message.
  if (upstream.status === 409 || upstream.status === 410) {
    const parsed = pollResults.safeParse(await upstream.json().catch(() => null));
    if (!parsed.success) return error(502, "Voting is temporarily unavailable.");
    const message =
      upstream.status === 409 ? "You've already voted in this poll." : "Voting has closed.";
    return Response.json({ error: message, ...parsed.data }, { status: upstream.status, headers });
  }
  if (!upstream.ok) return error(503, "Voting is temporarily unavailable.");
  const schema = endpoint === "summary" ? awardSummary : pollResults;
  const parsed = schema.safeParse(await upstream.json());
  if (!parsed.success) return error(502, "Voting is temporarily unavailable.");
  return parsed.data;
}

async function voterHash(request: Request, key: CryptoKey) {
  const id = await readVoter(request, key);
  return id ? await sign(key, `voter:${id}`) : undefined;
}

async function summary(request: Request, awardId: string) {
  const settings = config();
  if (!settings) return error(503, "Voting is unavailable right now.");
  const award = getAward(awardId);
  if (!award) return error(404, "Award not found.");
  try {
    const key = await hmacKey(settings.secret);
    const voter = await voterHash(request, key);
    const data = await store(settings.base, settings.secret, "summary", {
      award: award.key,
      voter,
    });
    return data instanceof Response ? data : Response.json(data, { headers });
  } catch {
    return error(503, "Voting is temporarily unavailable.");
  }
}

async function results(request: Request) {
  const settings = config();
  if (!settings) return error(503, "Voting is unavailable right now.");
  const search = new URL(request.url).searchParams;
  const awardId = search.get("award");
  if (awardId !== null) return summary(request, awardId);
  const poll = getPoll(search.get("poll") ?? "");
  if (!poll) return error(404, "Poll not found.");
  try {
    const key = await hmacKey(settings.secret);
    const voter = await voterHash(request, key);
    const data = await store(settings.base, settings.secret, "results", { poll: poll.id, voter });
    return data instanceof Response ? data : Response.json(data, { headers });
  } catch {
    return error(503, "Voting is temporarily unavailable.");
  }
}

async function vote(request: Request) {
  const settings = config();
  if (!settings) return error(503, "Voting is unavailable right now.");
  const url = new URL(request.url);
  const fetchSite = request.headers.get("sec-fetch-site");
  if (request.headers.get("origin") !== url.origin || (fetchSite && fetchSite !== "same-origin")) {
    return error(403, "Invalid request origin.");
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return error(415, "Expected JSON.");
  }
  let raw: unknown;
  try {
    const text = await request.text();
    if (text.length > 2048) return error(413, "Vote request is too large.");
    raw = JSON.parse(text);
  } catch {
    return error(400, "Invalid JSON.");
  }
  const input = voteSchema.safeParse(raw);
  if (!input.success) return error(400, "Invalid vote.");
  const poll = getPoll(input.data.poll);
  if (!poll) return error(404, "Poll not found.");
  if (!poll.options.some((option) => option.id === input.data.option)) {
    return error(400, "That choice isn't in this poll.");
  }
  if (isClosed(getAward(poll.award)!)) return error(410, "Voting has closed.");

  try {
    const key = await hmacKey(settings.secret);
    let id = await readVoter(request, key);
    let setCookie: string | undefined;
    if (!id) {
      id = hex(crypto.getRandomValues(new Uint8Array(32)));
      const token = `${id}.${Math.floor(Date.now() / 1000)}`;
      const signature = await sign(key, `cookie:${token}`);
      const secure = url.protocol === "https:" ? "; Secure" : "";
      setCookie = `${COOKIE}=${token}.${signature}; Path=/api/polls; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_AGE}${secure}`;
    }
    // Use platform-provided client IPs; the store only sees a keyed hash, for rate limiting.
    const trustedIp = process.env["VERCEL"]
      ? request.headers.get("x-vercel-forwarded-for")
      : request.headers.get("cf-connecting-ip");
    const network = trustedIp ? await sign(key, `network:${trustedIp}`) : undefined;
    const data = await store(settings.base, settings.secret, "vote", {
      poll: poll.id,
      option: input.data.option,
      voter: await sign(key, `voter:${id}`),
      network,
    });
    if (data instanceof Response) return data;
    return Response.json(data, {
      headers: { ...headers, ...(setCookie ? { "Set-Cookie": setCookie } : {}) },
    });
  } catch {
    return error(503, "Voting is temporarily unavailable.");
  }
}

export const Route = createFileRoute("/api/polls")({
  server: {
    handlers: {
      GET: ({ request }) => results(request),
      POST: ({ request }) => vote(request),
    },
  },
});
