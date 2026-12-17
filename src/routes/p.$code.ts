import { createFileRoute } from "@tanstack/react-router";
import { pollPath } from "@/lib/polls";
import { serverCatalog } from "@/lib/poll-store.server";

// Short share links: /p/{code} sends readers (and link-preview crawlers) to the poll's page.
export const Route = createFileRoute("/p/$code")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const catalog = await serverCatalog().catch(() => null);
        if (!catalog)
          return new Response("Polls are unavailable right now.", {
            status: 503,
            headers: { "Cache-Control": "no-store", "Retry-After": "60" },
          });
        const poll = catalog.getPollByCode(params.code);
        if (!poll)
          return new Response("Not found", {
            status: 404,
            headers: { "Cache-Control": "public, max-age=300" },
          });
        return new Response(null, {
          status: 301,
          headers: { Location: pollPath(poll), "Cache-Control": "public, max-age=86400" },
        });
      },
    },
  },
});
