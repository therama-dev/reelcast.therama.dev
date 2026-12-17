import { createFileRoute } from "@tanstack/react-router";
import { getPollByCode, pollPath } from "@/lib/polls";

// Short share links: /p/{code} sends readers (and link-preview crawlers) to the poll's page.
export const Route = createFileRoute("/p/$code")({
  server: {
    handlers: {
      GET: ({ params }) => {
        const poll = getPollByCode(params.code);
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
