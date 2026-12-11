import type { Delivery } from "./delivery-queries";
import { parseReportSearch, type ReportPeriod, type ReportSearch } from "./report-period";

export const socialPlatforms = ["facebook", "instagram", "threads", "bluesky", "telegram", "slack", "discord", "reddit", "mastodon"] as const;
export type SocialPlatform = typeof socialPlatforms[number];
export const socialOutcomes = ["pending", "sending", "sent", "failed", "uncertain"] as const;
export type SocialOutcome = typeof socialOutcomes[number];
export const outcomeLabels: Record<SocialOutcome, string> = {
  pending: "Waiting", sending: "Sending", sent: "Sent", failed: "Failed", uncertain: "Needs verification",
};
export const platformLabels: Record<SocialPlatform, string> = {
  facebook: "Facebook", instagram: "Instagram", threads: "Threads", bluesky: "Bluesky",
  telegram: "Telegram", slack: "Slack", discord: "Discord", reddit: "Reddit", mastodon: "Mastodon",
};

export type SocialSearch = ReportSearch & {
  platform?: SocialPlatform;
  basis?: "posted";
  outcome?: SocialOutcome;
  period?: "previous";
};

export function parseSocialSearch(search: Record<string, unknown>): SocialSearch {
  const report = parseReportSearch(search);
  const platform = socialPlatforms.find((key) => key === search["platform"]);
  const basis = search["basis"] === "posted" ? "posted" as const : undefined;
  const outcome = socialOutcomes.find((key) => key === search["outcome"]);
  return {
    ...report,
    ...(platform && { platform }),
    ...(basis && { basis }),
    ...(!basis && outcome && { outcome }),
    ...(report.compare !== "off" && search["period"] === "previous" && { period: "previous" as const }),
  };
}

export function parseDeliverySearch(search: Record<string, unknown>): SocialSearch & { origin?: "social" } {
  return search["origin"] === "social" ? { ...parseSocialSearch(search), origin: "social" } : {};
}

export type SocialStats = Record<"posted" | "queued" | SocialOutcome, number>;
type Pair = { current: SocialStats; previous: SocialStats | null };
export type SocialReport = {
  current: ReportPeriod;
  previous: ReportPeriod | null;
  partial: boolean;
  totals: Pair;
  platforms: (Pair & { destination: SocialPlatform; configured: boolean })[];
  daily: (Pair & { day: string; previousDay: string | null })[];
};
export type SocialLedger = {
  data: (Delivery & { outcome: SocialOutcome; destination: SocialPlatform })[];
  nextCursor: string | null;
};
export const socialReportKey = ["admin", "social-report"] as const;
export const socialLedgerKey = ["admin", "social-ledger"] as const;
