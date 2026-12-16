import { createFileRoute } from "@tanstack/react-router";
import { forwardDigest, isDigestToken, readJson } from "@/lib/digest-proxy.server";

export const Route = createFileRoute("/api/digests/unsubscribe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await readJson(request);
        if (!body || !isDigestToken(body.token))
          return Response.json({ error: "Invalid link." }, { status: 400 });
        return forwardDigest("POST", "/api/v1/digests/unsubscribe", {
          token: body.token,
          action: "unsubscribe",
        });
      },
    },
  },
});
