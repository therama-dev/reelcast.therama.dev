import { POLL_IMAGE_BASE } from "./polls";

/**
 * The poll images moved to ott-api, which draws them whatever hosts this app. Old /og/polls/{file}.jpg links
 * (shared posts, cached previews) go there with their query string, so ?v= still gets past caches.
 */
export function pollImageRedirect(file: string, search = ""): Response {
  if (!/^[a-z0-9-]{1,160}\.jpg$/.test(file)) return new Response("Not found", { status: 404 });
  return new Response(null, {
    status: 301,
    headers: { location: `${POLL_IMAGE_BASE}/${file}${search}`, "cache-control": "public, max-age=86400" },
  });
}
