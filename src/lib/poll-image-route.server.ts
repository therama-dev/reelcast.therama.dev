import {
  isClosed,
  percent,
  type Award,
  type Poll,
  type PollCatalog,
  type PollImageFormat,
} from "./polls";
import {
  closingLine,
  highlightCount,
  pollBrand,
  type PollCard,
  type ResultsCard,
} from "./poll-brand";
import { currentResults, serverCatalog } from "./poll-store.server";

type Tile = PollCard["tiles"][number];

// One tile per film or series, from any option that stands for it (its poster, not a person's photo).
const byFilm = (polls: Poll[]) =>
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
                image: o.poster,
                film: o.film,
                media: o.media,
                tmdbId: o.tmdbId,
              },
            ] as const,
        ),
    ),
  );

/** The films with the most nominations lead an image; ones with a poster come first. */
function topTiles(polls: Poll[], count = 12): Tile[] {
  const seen = new Map<string, number>();
  for (const poll of polls)
    for (const o of poll.options) seen.set(o.film, (seen.get(o.film) ?? 0) + 1);
  const films = [...seen.entries()].sort((a, b) => b[1] - a[1]).map(([film]) => film);
  const map = byFilm(polls);
  const withPoster = films.filter((f) => map.get(f)?.image);
  const ordered = [...withPoster, ...films.filter((f) => !withPoster.includes(f))];
  return ordered.flatMap((f) => map.get(f) ?? []).slice(0, count);
}

function indexCard(catalog: PollCatalog): PollCard {
  return {
    event: "Awards season",
    pill: "Globes and Oscars",
    counter: null,
    headline: "Awards season polls",
    line: "Predict the Golden Globes and pick the Oscar nominees.",
    closes: null,
    status: `${catalog.polls.length} categories to vote on`,
    tiles: topTiles(catalog.polls),
  };
}

function awardCard(award: Award): PollCard {
  const winner = award.mode === "winner";
  return {
    event: award.event,
    pill: winner ? "Predict the winners" : "Shortlists",
    counter: null,
    headline: award.name,
    line: winner ? `Who will win at the ${award.event}?` : `Who should the ${award.name} nominate?`,
    closes: closingLine(award),
    status: `${award.polls.length} categories to vote on`,
    tiles: topTiles(award.polls),
  };
}

async function resultsCard(poll: Poll, award: Award): Promise<ResultsCard | null> {
  const results = await currentResults(poll.id);
  if (!results) return null;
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
    ...pollBrand(poll, award),
    total: results.total,
    closed: isClosed(award),
    highlight: highlightCount(award),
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
  const catalog = await serverCatalog().catch(() => null);
  if (!catalog) return unavailable();

  if (match[2]) {
    // A snapshot of the vote as it stands: fresh at the edge for five minutes.
    const poll = catalog.getPoll(name);
    if (!poll) return notFound();
    try {
      const card = await resultsCard(poll, catalog.getAward(poll.award)!);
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

  const award = catalog.getAward(name);
  const poll = catalog.getPoll(name);
  const card =
    name === "index"
      ? indexCard(catalog)
      : award
        ? awardCard(award)
        : poll
          ? renderer.pollCard(poll, catalog.getAward(poll.award)!)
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
