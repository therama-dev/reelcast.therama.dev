import { createServerFn } from "@tanstack/react-start";
import { apiGet } from "./movies.server";
import type { AnalyticsDays, PublicStatsResult } from "./status.types";

/** Public-facing content statistics: strictly excludes AI tokens, keys, providers, strategies, and internal errors. */
export const getPublicStats = createServerFn({ method: "GET" })
  .inputValidator((data: { days?: AnalyticsDays } | undefined) => ({
    days: data?.days ?? "30",
  }))
  .handler(async ({ data }): Promise<PublicStatsResult> => {
    const fetchedAt = new Date().toISOString();
    try {
      return await apiGet<PublicStatsResult>(`/api/v1/stats?days=${data.days}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("public-stats:", message);
      return {
        stats: null,
        fetchedAt,
        error: "Statistics are temporarily unavailable.",
      };
    }
  });
