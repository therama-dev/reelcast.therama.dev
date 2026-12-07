import { apiGetAdmin } from "./movies.server";
import type {
  AnalyticsData,
  AnalyticsDays,
  AnalyticsResult,
  AnnouncementStats,
  IngestRun,
  SocialAnalyticsData,
  SocialAnalyticsResult,
  StatusResult,
  VisitorAnalyticsData,
  VisitorAnalyticsResult,
} from "./status.types";

/** Fetches the exact StatusResult payload rendered by /status?statusTab=service. */
export async function fetchStatusResult(): Promise<StatusResult> {
  const fetchedAt = new Date().toISOString();
  const [stats, runs] = await Promise.allSettled([
    apiGetAdmin<AnnouncementStats>("/api/v1/announcements/stats"),
    apiGetAdmin<{ data: IngestRun[] }>("/api/v1/ingest/runs?limit=8"),
  ]);
  const failures = [stats, runs]
    .filter((r): r is PromiseRejectedResult => r.status === "rejected")
    .map((r) => (r.reason instanceof Error ? r.reason.message : String(r.reason)));
  if (failures.length) console.error("status:", failures);
  return {
    stats: stats.status === "fulfilled" ? stats.value : null,
    runs: runs.status === "fulfilled" ? runs.value.data : [],
    fetchedAt,
    ...(failures.length
      ? { error: `ott-api unreachable or failing: ${failures.join("; ")}` }
      : {}),
  };
}

/** Fetches the AnalyticsResult payload rendered by /status?statusTab=analytics. */
export async function fetchAnalyticsResult(days: AnalyticsDays): Promise<AnalyticsResult> {
  const fetchedAt = new Date().toISOString();
  try {
    const analytics = await apiGetAdmin<AnalyticsData>(`/api/v1/analytics?days=${days}`);
    return { analytics, fetchedAt };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("analytics:", message);
    return {
      analytics: null,
      fetchedAt,
      error: `ott-api analytics unreachable or failing: ${message}`,
    };
  }
}

export async function fetchVisitorsResult(days: AnalyticsDays): Promise<VisitorAnalyticsResult> {
  const fetchedAt = new Date().toISOString();
  try {
    const visitors = await apiGetAdmin<VisitorAnalyticsData>(`/api/v1/analytics/visitors?days=${days}`);
    return { visitors, fetchedAt };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      visitors: null,
      fetchedAt,
      error: `ott-api visitors unreachable or failing: ${message}`,
    };
  }
}

export async function fetchSocialResult(days: AnalyticsDays): Promise<SocialAnalyticsResult> {
  const fetchedAt = new Date().toISOString();
  try {
    const social = await apiGetAdmin<SocialAnalyticsData>(`/api/v1/analytics/social?days=${days}`);
    return { social, fetchedAt };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      social: null,
      fetchedAt,
      error: `ott-api social analytics unreachable or failing: ${message}`,
    };
  }
}
