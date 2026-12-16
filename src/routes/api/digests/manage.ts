import { createFileRoute } from "@tanstack/react-router";
import { forwardDigest, isDigestToken } from "@/lib/digest-proxy.server";

export const Route = createFileRoute("/api/digests/manage")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const token = new URL(request.url).searchParams.get("token");
        if (!isDigestToken(token))
          return Response.json({ data: { state: "invalid" } }, { status: 400 });
        return forwardDigest("GET", `/api/v1/digests/manage?token=${encodeURIComponent(token)}`);
      },
    },
  },
});
