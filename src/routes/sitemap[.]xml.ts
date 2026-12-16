import { createFileRoute } from "@tanstack/react-router";
import { sitemapIndexResponse } from "@/lib/sitemap.server";

// Sitemaps must sit at the site root to cover every page, so these two server routes live outside src/routes/api/.
export const Route = createFileRoute("/sitemap.xml")({
  server: { handlers: { GET: () => sitemapIndexResponse() } },
});
