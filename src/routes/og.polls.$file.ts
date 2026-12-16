import { createFileRoute } from "@tanstack/react-router";
import { pollImageResponse } from "@/lib/poll-image-route.server";

// /og/polls/{slug}.png (link preview), {slug}-post.png and {slug}-story.png; slug "index" is /polls.
export const Route = createFileRoute("/og/polls/$file")({
  server: { handlers: { GET: ({ params }) => pollImageResponse(params.file) } },
});
