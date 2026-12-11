export const sourceTypeLabels = { announcement: "Announcements", ott_release: "OTT releases" } as const;
export const subscriptionLabels = {
  active: "Active", disabled: "Disabled", unsubscribed: "Unsubscribed", deleted: "Deleted",
} as const;
export const pollHealthLabels = {
  healthy: "Healthy", down: "Failed", stale: "Overdue", checking: "Awaiting poll", disabled: "Poller disabled",
} as const;
export const pollResultLabels = { success: "Succeeded", not_modified: "Not modified", failed: "Failed" } as const;

type SourceType = keyof typeof sourceTypeLabels;
type Subscription = keyof typeof subscriptionLabels;
type PollHealth = keyof typeof pollHealthLabels;
type Evidence = "current" | "stale" | "unavailable" | "unlinked";

export type RssSearch = { status?: Subscription; type?: SourceType; health?: PollHealth | "unknown" };
export function parseRssSearch(search: Record<string, unknown>): RssSearch {
  const status = (Object.keys(subscriptionLabels) as Subscription[]).find((key) => search["status"] === key);
  const type = (Object.keys(sourceTypeLabels) as SourceType[]).find((key) => search["type"] === key);
  const health = (Object.keys(pollHealthLabels) as PollHealth[]).find((key) => search["health"] === key);
  return {
    ...(status && { status }),
    ...(type && { type }),
    ...(health && { health }),
    ...(search["health"] === "unknown" && { health: "unknown" as const }),
  };
}

export type RssSource = {
  sourceType: SourceType;
  sourceKey: string;
  sourceName: string;
  feedHost: string | null;
  status: Subscription;
  subscribedAt: string;
  lastDataAt: string | null;
  unsubscribedAt: string | null;
  deletedAt: string | null;
  reason: string | null;
  lastPollAt: string | null;
  pollHealth: PollHealth | null;
  pollEvidence?: Evidence;
};

type RssPoll = { at: string; status: keyof typeof pollResultLabels; items: number | null; error: string | null };
export type RssSourceDetail = RssSource & {
  polls: (RssPoll & { id: string; runId: string })[];
  agents?: { id: number; name: string; status: PollHealth; polls: RssPoll[] }[];
};

export function healthLabel(source: RssSource) {
  if (source.pollHealth) return pollHealthLabels[source.pollHealth];
  if (source.pollEvidence === "unlinked") return "No linked agent";
  if (source.pollEvidence === "stale") return "Cached evidence";
  return "Evidence unavailable";
}
