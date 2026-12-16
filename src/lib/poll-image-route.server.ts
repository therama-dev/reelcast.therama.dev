import { awards, getAward, getPoll, polls, type Award, type PollImageFormat } from "./polls";
import type { PollCard } from "./poll-image.server";

// A few widely known titles stand for the whole set on the hub and award images.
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

const byFilm = () =>
  new Map(polls.flatMap((p) => p.options.map((o) => [o.film, o.tmdbId] as const)));

function tilesFor(films: string[]): PollCard["tiles"] {
  const map = byFilm();
  const known = films.filter((f) => map.has(f));
  return known.map((title) => ({ title, tmdbId: map.get(title) ?? null }));
}

function indexCard(): PollCard {
  const total = awards.reduce((n, a) => n + a.polls.length, 0);
  return {
    kicker: "Awards season polls",
    question: "Predict the Golden Globes and pick the Oscar nominees",
    path: "/polls",
    cta: `Vote now: ${total} categories`,
    tiles: tilesFor(INDEX_FILMS),
  };
}

function awardCard(award: Award): PollCard {
  // The films with the most nominations across the award's categories lead its image.
  const seen = new Map<string, number>();
  for (const poll of award.polls)
    for (const o of poll.options) seen.set(o.film, (seen.get(o.film) ?? 0) + 1);
  const films = [...seen.entries()].sort((a, b) => b[1] - a[1]).map(([film]) => film);
  const mapped = films.filter((f) => byFilm().get(f));
  return {
    kicker: award.event,
    question:
      award.mode === "winner"
        ? `Who will win at the ${award.event}?`
        : `Who should the ${award.name} nominate?`,
    path: `/polls/${award.id}`,
    cta: `Vote now: ${award.polls.length} categories`,
    tiles: [...mapped, ...films.filter((f) => !mapped.includes(f))]
      .slice(0, 12)
      .map((title) => ({ title, tmdbId: byFilm().get(title) ?? null })),
  };
}

export async function pollImageResponse(file: string): Promise<Response> {
  const match = /^([a-z0-9-]+?)(?:-(post|story))?\.jpg$/.exec(file);
  const name = match?.[1] ?? "";
  // The renderer carries its fonts and wasm inline, so it loads only when an image is asked for.
  const { pollCard, renderPollImage } = await import("./poll-image.server");
  const award = getAward(name);
  const poll = getPoll(name);
  const card =
    name === "index" ? indexCard() : award ? awardCard(award) : poll ? pollCard(poll) : null;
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
