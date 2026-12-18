import { createFileRoute } from "@tanstack/react-router";
import { pollImageRedirect } from "@/lib/poll-image-redirect";

// Old poll image links: /og/polls/{name}[-results][-post|-story].jpg now redirect to ott-api.
export const Route = createFileRoute("/og/polls/$file")({
  server: {
    handlers: { GET: ({ params, request }) => pollImageRedirect(params.file, new URL(request.url).search) },
  },
});
