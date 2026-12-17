import { reelcastOriginHeaders } from "./ott-origin.server";
import {
  buildCatalog,
  pollCatalogData,
  pollResults,
  type PollCatalog,
  type PollCatalogData,
  type PollResults,
} from "./polls";

// The awards, categories and nominees, and the votes, all live in ott-ingest (/api/v1/polls/*). The
// catalog is public; votes and results sit behind the same server-only secret as reactions.
export type PollEndpoint = "results" | "vote" | "summary";

const apiBase = () =>
  process.env["OTT_API_BASE_URL"]?.replace(/\/+$/, "") || "https://ott-api.therama.dev";

export function storeConfig() {
  const secret = process.env["REELCAST_REACTIONS_SECRET"] ?? "";
  const base = apiBase();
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

// The catalog changes a few times a season, so each server holds it for five minutes, and keeps the
// last good copy if ott-ingest can't be reached.
const CATALOG_TTL_MS = 5 * 60 * 1000;
let catalog: { at: number; data: PollCatalogData } | null = null;
let pendingCatalog: Promise<PollCatalogData> | null = null;

async function fetchCatalog(): Promise<PollCatalogData> {
  const path = "/api/v1/polls/awards";
  const origin = await reelcastOriginHeaders("GET", path);
  const res = await fetch(`${apiBase()}${path}`, {
    headers: { accept: "application/json", ...origin },
    signal: AbortSignal.timeout(6_500),
  });
  if (!res.ok) throw new Error(`ott-api ${path} -> HTTP ${res.status}`);
  const body = (await res.json()) as { data?: unknown };
  return pollCatalogData.parse(body.data);
}

/** The awards polls catalog as ott-ingest serves it. Throws only when there's no copy at all. */
export async function getCatalogData(now = Date.now()): Promise<PollCatalogData> {
  if (catalog && now - catalog.at < CATALOG_TTL_MS) return catalog.data;
  pendingCatalog ??= fetchCatalog()
    .then((data) => {
      catalog = { at: Date.now(), data };
      return data;
    })
    .finally(() => {
      pendingCatalog = null;
    });
  try {
    return await pendingCatalog;
  } catch (error) {
    if (catalog) return catalog.data;
    throw error;
  }
}

let built: { data: PollCatalogData; catalog: PollCatalog } | null = null;

/** The catalog shaped for lookups (polls by id, slug and short code). */
export async function serverCatalog(): Promise<PollCatalog> {
  const data = await getCatalogData();
  if (built?.data !== data) built = { data, catalog: buildCatalog(data) };
  return built.catalog;
}

/** For tests: forget the held catalog. */
export function clearCatalogCache() {
  catalog = null;
  built = null;
}
