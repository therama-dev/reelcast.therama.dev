import { createFileRoute } from "@tanstack/react-router";
import { forwardDigest, isDigestToken, readJson } from "@/lib/digest-proxy.server";

const FREQUENCIES = new Set(["daily", "weekly", "monthly"]);

export const Route = createFileRoute("/api/digests/preferences")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await readJson(request);
        if (!body || !isDigestToken(body.token))
          return Response.json({ error: "Invalid link." }, { status: 400 });
        const frequencies = Array.isArray(body.frequencies)
          ? body.frequencies.filter((f): f is string => typeof f === "string" && FREQUENCIES.has(f))
          : [];
        return forwardDigest("POST", "/api/v1/digests/preferences", {
          token: body.token,
          action: "save",
          frequencies,
        });
      },
    },
  },
});
