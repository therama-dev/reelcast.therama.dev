import { reelcastOriginHeaders } from "./ott-origin.server";
import { pollResults, type PollResults } from "./polls";

// Votes live in ott-ingest (/api/v1/polls/*), beside reactions, behind the same server-only secret.
export type PollEndpoint = "results" | "vote" | "summary";

export function storeConfig() {
  const secret = process.env["REELCAST_REACTIONS_SECRET"] ?? "";
  const base =
    process.env["OTT_API_BASE_URL"]?.replace(/\/+$/, "") || "https://ott-api.therama.dev";
  if (secret.length < 32 || /\s/.test(secret) || !/^https?:\/\//.test(base)) return null;
  return { secret, base };
}

/** POSTs to ott-ingest's poll API with the proxy secret and the signed origin headers. */
export async function callStore(
  settings: { secret: string; base: string },
  endpoint: PollEndpoint,
  payload: unknown,
  timeout = 6_500,
) {
  const path = `/api/v1/polls/${endpoint}`;
  const origin = await reelcastOriginHeaders("POST", path);
  return fetch(`${settings.base}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.secret}`,
      ...origin,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeout),
  });
}

/** A poll's tallies right now, for share images; null when the store can't be reached. */
export async function currentResults(pollId: string): Promise<PollResults | null> {
  const settings = storeConfig();
  if (!settings) return null;
  try {
    const res = await callStore(settings, "results", { poll: pollId }, 4_000);
    if (!res.ok) return null;
    const parsed = pollResults.safeParse(await res.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
