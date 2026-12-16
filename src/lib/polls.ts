/**
 * Reader polls for awards season: the 84th Golden Globes (predict the winners) and the 99th Oscars
 * shortlists (pick who should be nominated). Pure data and helpers, safe on the server and the
 * client. The nominee lists live in ./awards.
 */
import { z } from "zod";
import { slugify } from "@/lib/seo";
import { GOLDEN_GLOBES_84, GOLDEN_GLOBES_84_WINNERS } from "./awards/golden-globes-84";
import { OSCARS_99 } from "./awards/oscars-99";
import type { RawCategory, RawOption, RawSection } from "./awards/types";
import { POLL_FILM_TMDB } from "./poll-films";

export type AwardId = "golden-globes" | "oscars";

/** `film` is the film or show the option stands for (a song's film); `tmdbId` is null when unmatched. */
export type PollOption = {
  id: string;
  label: string;
  detail?: string;
  film: string;
  tmdbId: number | null;
};
export type Poll = {
  /** Store key, unique across awards: "{award key}-{slug}", e.g. "gg84-best-director". */
  id: string;
  award: AwardId;
  slug: string;
  section: string;
  category: string;
  question: string;
  options: PollOption[];
  /** Option id of the announced winner, once known. */
  winner: string | null;
};
export type Award = {
  id: AwardId;
  /** Prefix of its polls' store keys. */
  key: "gg84" | "oscars99";
  name: string;
  event: string;
  /** "winner": predict who wins. "nominee": pick who should be nominated from a shortlist. */
  mode: "winner" | "nominee";
  tagline: string;
  description: string;
  /** Voting closes at this instant (the ceremony start, or the nominations announcement). */
  closesAt: string;
  closesLabel: string;
  shortDate: string;
  sections: { name: string; polls: Poll[] }[];
  polls: Poll[];
};

function option(raw: RawOption, filmFrom: "label" | "detail"): PollOption {
  const [label, detail] = typeof raw === "string" ? [raw, undefined] : raw;
  const film = detail?.startsWith("from ")
    ? detail.slice(5)
    : filmFrom === "detail" && detail
      ? detail
      : label;
  return {
    id: slugify(detail ? `${label} ${detail}` : label),
    label,
    ...(detail ? { detail } : {}),
    film,
    tmdbId: POLL_FILM_TMDB[film] ?? null,
  };
}

type AwardInfo = Omit<Award, "sections" | "polls">;

function buildAward(
  info: AwardInfo,
  sections: RawSection[],
  question: (category: string) => string,
  winners: Readonly<Record<string, string>> = {},
): Award {
  const built = sections.map((section) => ({
    name: section.name,
    polls: section.categories.map(([category, options, film]: RawCategory): Poll => {
      const slug = slugify(category);
      return {
        id: `${info.key}-${slug}`,
        award: info.id,
        slug,
        section: section.name,
        category,
        question: question(category),
        options: options.map((raw) => option(raw, film ?? "label")),
        winner: winners[slug] ?? null,
      };
    }),
  }));
  return { ...info, sections: built, polls: built.flatMap((s) => s.polls) };
}

export const goldenGlobes = buildAward(
  {
    id: "golden-globes",
    key: "gg84",
    name: "Golden Globes",
    event: "84th Golden Globes",
    mode: "winner",
    tagline: "Predict the winners",
    description: "Predict the winners before the ceremony.",
    closesAt: "2027-01-11T01:00:00Z",
    closesLabel: "Voting closes when the ceremony starts on January 10.",
    shortDate: "Ceremony Jan 10",
  },
  GOLDEN_GLOBES_84,
  (category) => `Who will win ${category}?`,
  GOLDEN_GLOBES_84_WINNERS,
);

export const oscars = buildAward(
  {
    id: "oscars",
    key: "oscars99",
    name: "Oscars",
    event: "99th Oscars",
    mode: "nominee",
    tagline: "Pick the nominees",
    description: "Pick who should make the cut from the shortlists.",
    closesAt: "2027-01-21T13:30:00Z",
    closesLabel: "Voting closes when nominations are announced on January 21.",
    shortDate: "Nominations Jan 21",
  },
  [{ name: "99th Oscars shortlists", categories: OSCARS_99 }],
  (category) => `Who should make the cut for ${category}?`,
);

export const awards: Award[] = [goldenGlobes, oscars];
const awardById = new Map(awards.map((a) => [a.id, a]));
export const getAward = (id: string) => awardById.get(id as AwardId) ?? null;

/** Every poll across both awards. */
export const polls: Poll[] = awards.flatMap((a) => a.polls);
const byId = new Map(polls.map((p) => [p.id, p]));
/** A poll by its store key ("gg84-best-director"). */
export const getPoll = (id: string) => byId.get(id) ?? null;
export const getAwardPoll = (award: string, slug: string) =>
  getAward(award)?.polls.find((p) => p.slug === slug) ?? null;
export const awardPath = (award: AwardId) => `/polls/${award}`;
export const pollPath = (poll: Pick<Poll, "award" | "slug">) => `/polls/${poll.award}/${poll.slug}`;

export const isClosed = (award: Pick<Award, "closesAt">, now = Date.now()) =>
  now >= Date.parse(award.closesAt);

/** "Jan 10 · 25 days to go", counted in whole days to the close. */
export function countdown(award: Award, now = Date.now()): string {
  const days = Math.ceil((Date.parse(award.closesAt) - now) / 86_400_000);
  if (days <= 0) return "Voting closed";
  return days === 1 ? "Closes tomorrow" : `${days} days to go`;
}

/** The first poll after `from` (wrapping round) that isn't in the ballot, or null. */
export function nextUnvoted(award: Award, from: string, ballot: Record<string, string>) {
  const list = award.polls;
  const start = list.findIndex((p) => p.id === from);
  for (let k = 1; k <= list.length; k++) {
    const poll = list[(start + k) % list.length]!;
    if (!ballot[poll.id]) return poll;
  }
  return null;
}

/** Share images, drawn on request from the poll and its posters (see poll-image.server.tsx). */
export type PollImageFormat = "link" | "post" | "story";
export const POLL_IMAGE_SIZES: Record<PollImageFormat, { width: number; height: number }> = {
  link: { width: 1200, height: 630 },
  post: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
};
/** `name` is a poll id, an award id, or "index" for the hub. */
export const pollImagePath = (name: string, format: PollImageFormat = "link") =>
  `/og/polls/${name}${format === "link" ? "" : `-${format}`}.jpg`;

const count = z.number().int().nonnegative();
export const pollResults = z.object({
  poll: z.string(),
  counts: z.record(z.string(), count),
  total: count,
  myVote: z.string().nullable(),
});
export type PollResults = z.infer<typeof pollResults>;

/** One award's progress for this browser: each voted poll's total and pick. */
export const awardSummary = z.object({
  award: z.string(),
  polls: z.record(z.string(), z.object({ total: count, myVote: z.string().nullable() })),
});
export type AwardSummary = z.infer<typeof awardSummary>;

/** Share of the vote as a whole percent; 0 when nobody has voted. */
export function percent(votes: number, total: number): number {
  return total > 0 ? Math.round((votes / total) * 100) : 0;
}
