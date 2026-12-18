/**
 * What a poll's share image says, kept apart from the renderer (which carries its fonts and wasm
 * inline) so routes and tests can shape a card without loading it.
 */
import type { Award, Poll } from "./polls";

export const POLL_CTA = "Vote at reelcast.therama.dev/polls";

/** The header, pill, headline and closing line every image carries. */
export type PollBrand = {
  /** Right of the header: "84th Golden Globes". */
  event: string;
  /** The gold pill: the poll's section ("Film"), or "Shortlist". */
  pill: string;
  /** Beside the pill: "Category 12 of 28". */
  counter: string | null;
  /** The category, set large: "Best Director". */
  headline: string;
  /** One line under the headline. */
  line: string;
  /** "Voting closes Jan 10, 8 PM ET", or "Voting closed"; null when there is no single close. */
  closes: string | null;
};

/** A vote-now card: the nominees as poster tiles, no numbers. */
export type PollCard = PollBrand & {
  /** Bold line in the footer, above `closes`. */
  status: string;
  tiles: {
    title: string;
    /** The poster or photo from ott-ingest's catalog; null for a title card. */
    image: string | null;
    film: string;
    media: "movie" | "tv" | null;
    tmdbId: number | null;
  }[];
};

/** "Voting closes Jan 10, 8 PM ET" in US Eastern time, where both ceremonies are announced. */
export function closingLine(award: Pick<Award, "closesAt">, now = Date.now()): string {
  const at = new Date(award.closesAt);
  if (now >= at.getTime()) return "Voting closed";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const minute = get("minute");
  const time = `${get("hour")}${minute === "00" ? "" : `:${minute}`} ${get("dayPeriod").toUpperCase()}`;
  return `Voting closes ${get("month")} ${get("day")}, ${time} ET`;
}

/** How many leading rows are gold: the winner, or the five nominations a shortlist gets. */
export const highlightCount = (award: Pick<Award, "mode">) => (award.mode === "winner" ? 1 : 5);

export function pollBrand(poll: Poll, award: Award, now = Date.now()): PollBrand {
  const position = award.polls.findIndex((p) => p.id === poll.id) + 1;
  const winner = award.mode === "winner";
  return {
    event: award.event,
    pill: winner ? poll.section : "Shortlist",
    counter: position > 0 ? `Category ${position} of ${award.polls.length}` : null,
    headline: poll.category,
    line: winner ? "Who will win? Make your pick before the show." : "Who should make the cut?",
    closes: closingLine(award, now),
  };
}

export function pollCard(poll: Poll, award: Award, now = Date.now()): PollCard {
  const n = poll.options.length;
  return {
    ...pollBrand(poll, award, now),
    status: award.mode === "winner" ? `${n} nominees, one award` : `${n} on the shortlist`,
    tiles: poll.options.map((o) => ({
      title: o.film === o.label ? o.label : `${o.label} (${o.film})`,
      image: o.image,
      film: o.film,
      media: o.media,
      tmdbId: o.tmdbId,
    })),
  };
}

/** One poll's vote right now. Rows come sorted, most votes first. */
export type ResultsCard = PollBrand & {
  total: number;
  closed: boolean;
  /** How many leading rows are gold: 1 for a winner poll, 5 for a shortlist. */
  highlight: number;
  rows: { label: string; detail: string | null; share: number; image: string | null }[];
};

export function resultsStatus(card: Pick<ResultsCard, "total" | "closed">): string {
  if (card.total === 0) return "No votes yet. Be the first.";
  const votes = `${card.total.toLocaleString("en-IN")} ${card.total === 1 ? "vote" : "votes"}`;
  return card.closed ? `${votes}, voting closed` : `${votes} so far`;
}
