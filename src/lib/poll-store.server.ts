import { pollResults, type PollResults } from "./polls";

// The vote store (workers/polls): its address and secret stay on the server.
export function storeConfig() {
  const secret = process.env["POLLS_SECRET"] ?? "";
  const base = process.env["POLLS_API_URL"]?.replace(/\/+$/, "") ?? "";
  if (secret.length < 32 || /\s/.test(secret) || !/^https:\/\//.test(base)) return null;
  return { secret, base };
}

/** A poll's tallies right now, for share images; null when the store can't be reached. */
export async function currentResults(pollId: string): Promise<PollResults | null> {
  const settings = storeConfig();
  if (!settings) return null;
  try {
    const res = await fetch(`${settings.base}/results`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${settings.secret}` },
      body: JSON.stringify({ poll: pollId }),
      signal: AbortSignal.timeout(4_000),
    });
    if (!res.ok) return null;
    const parsed = pollResults.safeParse(await res.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
