import { POLL_EVENT, getPoll, polls, type PollImageFormat } from "./polls";
import type { PollCard } from "./poll-image.server";

// A few widely known titles stand for the whole set on the /polls index image.
const INDEX_FILMS = [
  "The Odyssey",
  "Project Hail Mary",
  "Dune: Part Three",
  "Michael",
  "Wuthering Heights",
  "Toy Story 5",
  "Digger",
  "Spider-Man: Brand New Day",
  "Wicked",
];

function indexCard(): PollCard {
  const byFilm = new Map(polls.flatMap((p) => p.options.map((o) => [o.film, o.tmdbId] as const)));
  return {
    kicker: `${POLL_EVENT} shortlists`,
    question: "Pick your winners in 12 Oscar shortlist polls",
    path: "/polls",
    cta: "Vote now: 12 categories",
    tiles: INDEX_FILMS.filter((f) => byFilm.has(f)).map((title) => ({
      title,
      tmdbId: byFilm.get(title) ?? null,
    })),
  };
}

export async function pollImageResponse(file: string): Promise<Response> {
  const match = /^([a-z0-9-]+?)(?:-(post|story))?\.jpg$/.exec(file);
  const slug = match?.[1];
  // The renderer carries its fonts and wasm inline, so it loads only when an image is asked for.
  const { pollCard, renderPollImage } = await import("./poll-image.server");
  const poll = slug && slug !== "index" ? getPoll(slug) : null;
  const card = slug === "index" ? indexCard() : poll ? pollCard(poll) : null;
  if (!match || !card)
    return new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": "public, max-age=300" },
    });
  const format = (match[2] ?? "link") as PollImageFormat;
  try {
    const { jpeg, complete } = await renderPollImage(card, format);
    // Full images are stable for a day at the edge; one missing a poster retries in ten minutes.
    const edge = complete ? "s-maxage=86400, stale-while-revalidate=604800" : "s-maxage=600";
    return new Response(jpeg, {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": `public, max-age=3600, ${edge}` },
    });
  } catch (err) {
    console.error("poll image failed", file, err);
    return new Response("Image unavailable", {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
