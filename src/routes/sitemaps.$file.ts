import { createFileRoute } from "@tanstack/react-router";
import { sitemapResponse } from "@/lib/sitemap.server";

export const Route = createFileRoute("/sitemaps/$file")({
  server: { handlers: { GET: ({ params }) => sitemapResponse(params.file) } },
});
