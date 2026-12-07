import { createFileRoute } from "@tanstack/react-router";
import { authorizeAdminApiRequest } from "@/lib/admin-session.server";
import { fetchSocialResult } from "@/lib/status.server";
import type { AnalyticsDays } from "@/lib/status.types";

function parseDays(raw: string | null): AnalyticsDays {
  if (raw === "7" || raw === "30" || raw === "90" || raw === "all") return raw;
  return "30";
}

export const Route = createFileRoute("/api/social")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const denied = await authorizeAdminApiRequest(request);
        if (denied) return denied;
        const url = new URL(request.url);
        const days = parseDays(url.searchParams.get("days"));
        const result = await fetchSocialResult(days);
        return Response.json(result, {
          status: result.social ? 200 : 502,
          headers: { "cache-control": "no-store" },
        });
      },
    },
  },
});
