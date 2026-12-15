import { createFileRoute } from "@tanstack/react-router";
import { reelcastOriginHeaders } from "@/lib/ott-origin.server";

const BASE = process.env["OTT_API_BASE_URL"]?.replace(/\/+$/, "") || "https://ott-api.therama.dev";

interface CfGeo {
  country?: string;
  city?: string;
  region?: string;
  continent?: string;
  timezone?: string;
  latitude?: string | number;
  longitude?: string | number;
}

function toFiniteNumber(val: string | number | undefined): number | null {
  if (val === undefined || val === null || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function decodeHeader(val: string | null): string | null {
  if (!val) return null;
  try {
    return decodeURIComponent(val);
  } catch {
    return val;
  }
}

export const Route = createFileRoute("/api/track")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: Record<string, unknown>;
        try {
          body = (await request.json()) as Record<string, unknown>;
        } catch {
          return Response.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
        }

        const cf = (request as Request & { cf?: CfGeo }).cf;
        const country =
          cf?.country ||
          request.headers.get("cf-ipcountry") ||
          request.headers.get("x-vercel-ip-country") ||
          null;
        const city =
          cf?.city ||
          request.headers.get("cf-ipcity") ||
          decodeHeader(request.headers.get("x-vercel-ip-city")) ||
          null;
        const region =
          cf?.region ||
          request.headers.get("cf-region") ||
          decodeHeader(request.headers.get("x-vercel-ip-country-region")) ||
          null;
        const continent = cf?.continent || request.headers.get("cf-ipcontinent") || null;
        const timezone =
          cf?.timezone ||
          request.headers.get("cf-timezone") ||
          request.headers.get("x-vercel-ip-timezone") ||
          null;
        const latitude = toFiniteNumber(
          cf?.latitude ??
            request.headers.get("cf-iplatitude") ??
            request.headers.get("x-vercel-ip-latitude") ??
            undefined,
        );
        const longitude = toFiniteNumber(
          cf?.longitude ??
            request.headers.get("cf-iplongitude") ??
            request.headers.get("x-vercel-ip-longitude") ??
            undefined,
        );

        const originHeaders = await reelcastOriginHeaders("POST", "/api/v1/analytics/visit");
        const headers: Record<string, string> = {
          "content-type": "application/json",
          ...originHeaders,
        };
        const token = process.env["ANALYTICS_INGEST_TOKEN"]?.trim();
        if (token) headers["x-analytics-token"] = token;

        try {
          const upstream = await fetch(`${BASE}/api/v1/analytics/visit`, {
            method: "POST",
            headers,
            body: JSON.stringify({
              ...body,
              country,
              city,
              region,
              continent,
              timezone,
              latitude,
              longitude,
              userAgent: request.headers.get("user-agent") || null,
            }),
            signal: AbortSignal.timeout(5_000),
          });
          return Response.json({ ok: upstream.ok }, { status: upstream.ok ? 200 : 202 });
        } catch {
          // Never fail client beacons if upstream is momentarily unreachable
          return Response.json({ ok: false }, { status: 202 });
        }
      },
    },
  },
});
