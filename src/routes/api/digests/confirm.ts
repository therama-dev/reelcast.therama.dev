import { createFileRoute } from "@tanstack/react-router";
import { forwardDigest, isDigestToken, readJson } from "@/lib/digest-proxy.server";

export const Route = createFileRoute("/api/digests/confirm")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await readJson(request);
        if (!body || !isDigestToken(body.token))
          return Response.json({ error: "Invalid link." }, { status: 400 });
        return forwardDigest("POST", "/api/v1/digests/confirm", { token: body.token });
      },
    },
  },
});
