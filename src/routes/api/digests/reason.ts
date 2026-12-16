import { createFileRoute } from "@tanstack/react-router";
import { forwardDigest, isDigestToken, readJson } from "@/lib/digest-proxy.server";

const REASONS = new Set(["too_many", "not_relevant", "use_site", "other"]);

export const Route = createFileRoute("/api/digests/reason")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await readJson(request);
        if (
          !body ||
          !isDigestToken(body.token) ||
          typeof body.reason !== "string" ||
          !REASONS.has(body.reason)
        ) {
          return Response.json({ error: "Invalid reason." }, { status: 400 });
        }
        return forwardDigest("POST", "/api/v1/digests/unsubscribe/reason", {
          token: body.token,
          reason: body.reason,
        });
      },
    },
  },
});
