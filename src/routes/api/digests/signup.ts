import { createFileRoute } from "@tanstack/react-router";
import { reelcastOriginHeaders } from "@/lib/ott-origin.server";

const BASE = process.env["OTT_API_BASE_URL"]?.replace(/\/+$/, "") || "https://ott-api.therama.dev";

export const Route = createFileRoute("/api/digests/signup")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
        }

        const forwardedFor =
          request.headers.get("cf-connecting-ip") ||
          request.headers.get("x-forwarded-for") ||
          "";

        try {
          const originHeaders = await reelcastOriginHeaders("POST", "/api/v1/digests/signup");
          const upstream = await fetch(`${BASE}/api/v1/digests/signup`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...originHeaders,
              ...(forwardedFor ? { "x-forwarded-for": forwardedFor } : {}),
            },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(10_000),
          });
          const data = (await upstream.json().catch(() => null)) as Record<string, unknown> | null;
          if (!data || (upstream.status >= 400 && !data.error && !data.message)) {
            return Response.json(
              { error: `Digest service returned HTTP ${upstream.status}.` },
              { status: upstream.status },
            );
          }
          return Response.json(data, { status: upstream.status });
        } catch {
          return Response.json(
            { error: "Unable to reach digest service right now. Please try again shortly." },
            { status: 502 },
          );
        }
      },
    },
  },
});
