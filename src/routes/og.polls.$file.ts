import { createFileRoute } from "@tanstack/react-router";
import { pollImageResponse } from "@/lib/poll-image-route.server";

// /og/polls/{slug}.jpg (link preview), {slug}-post.jpg and {slug}-story.jpg; slug "index" is /polls.
export const Route = createFileRoute("/og/polls/$file")({
  server: { handlers: { GET: ({ params }) => pollImageResponse(params.file) } },
});
