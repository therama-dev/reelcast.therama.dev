import { tmdbImage } from "./awards/tmdb";
import {
  awards,
  getAward,
  getPoll,
  polls,
  tmdbMatch,
  isClosed,
  percent,
  shortPath,
  type Award,
  type Poll,
  type PollImageFormat,
} from "./polls";
import type { PollCard, ResultsCard } from "./poll-image.server";
import { currentResults } from "./poll-store.server";

const HOST = "reelcast.therama.dev";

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

type Tile = PollCard["tiles"][number];

function posterOf(media: "movie" | "tv" | null, film: string) {
  const path = media ? tmdbMatch(media, film)?.path : null;
  return path ? tmdbImage(path) : null;
}

// One tile per film or series, from any option that stands for it (its poster, not a person's photo).
const byFilm = () =>
  new Map<string, Tile>(
    polls.flatMap((p) =>
      p.options
        .filter((o) => o.media)
        .map(
          (o) =>
            [
              o.film,
              {
                title: o.film,
                image: posterOf(o.media, o.film),
                film: o.film,
                media: o.media,
                tmdbId: o.tmdbId,
              },
            ] as const,
        ),
    ),
  );

function tilesFor(films: string[]): Tile[] {
  const map = byFilm();
  return films.flatMap((f) => map.get(f) ?? []);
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
  const map = byFilm();
  const mapped = films.filter((f) => map.get(f)?.tmdbId);
  return {
    kicker: award.event,
    question:
      award.mode === "winner"
        ? `Who will win at the ${award.event}?`
        : `Who should the ${award.name} nominate?`,
    path: `/polls/${award.id}`,
    cta: `Vote now: ${award.polls.length} categories`,
    tiles: tilesFor([...mapped, ...films.filter((f) => !mapped.includes(f))]).slice(0, 12),
  };
}

async function resultsCard(poll: Poll): Promise<ResultsCard | null> {
  const results = await currentResults(poll.id);
  if (!results) return null;
  const award = getAward(poll.award)!;
  const rows = poll.options
    .map((o) => ({ o, votes: results.counts[o.id] ?? 0 }))
    .sort((a, b) => b.votes - a.votes)
    .map(({ o, votes }) => ({
      label: o.label,
      detail: o.detail?.replace(/^from /, "") ?? null,
      share: percent(votes, results.total),
      image: o.image,
    }));
  return {
    kicker: `${award.event} · ${poll.category}`,
    question: poll.question,
    total: results.total,
    link: `${HOST}${shortPath(poll)}`,
    closed: isClosed(award),
    rows,
  };
}

const notFound = () =>
  new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=300" } });

const unavailable = () =>
  new Response("Image unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });

export async function pollImageResponse(file: string): Promise<Response> {
  const match = /^([a-z0-9-]+?)(-results)?(?:-(post|story))?\.jpg$/.exec(file);
  if (!match) return notFound();
  const name = match[1] ?? "";
  const format = (match[3] ?? "link") as PollImageFormat;
  // The renderer carries its fonts and wasm inline, so it loads only when an image is asked for.
  const renderer = await import("./poll-image.server");

  if (match[2]) {
    // A snapshot of the vote as it stands: fresh at the edge for five minutes.
    const poll = getPoll(name);
    if (!poll) return notFound();
    try {
      const card = await resultsCard(poll);
      if (!card) return unavailable();
      const { jpeg } = await renderer.renderResultsImage(card, format);
      return new Response(jpeg, {
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
        },
      });
    } catch (err) {
      console.error("poll results image failed", file, err);
      return unavailable();
    }
  }

  const award = getAward(name);
  const poll = getPoll(name);
  const card =
    name === "index"
      ? indexCard()
      : award
        ? awardCard(award)
        : poll
          ? renderer.pollCard(poll)
          : null;
  if (!card) return notFound();
  try {
    const { jpeg, complete } = await renderer.renderPollImage(card, format);
    // Full images are stable for a day at the edge; one missing a poster retries in ten minutes.
    const edge = complete ? "s-maxage=86400, stale-while-revalidate=604800" : "s-maxage=600";
    return new Response(jpeg, {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": `public, max-age=3600, ${edge}` },
    });
  } catch (err) {
    console.error("poll image failed", file, err);
    return unavailable();
  }
}
