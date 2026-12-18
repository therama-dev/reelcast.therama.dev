/**
 * Reader polls for awards season: the 84th Golden Globes (predict the winners) and the 99th Oscars
 * shortlists (pick who should be nominated). The awards, categories and nominees, with their TMDB
 * matches, live in ott-ingest's database and come from its catalog API (GET /api/v1/polls/awards);
 * this module only checks and shapes that data. Safe on the server and the client.
 */
import { z } from "zod";
import { personPath, titlePath } from "@/lib/seo";

export type AwardId = string;

/**
 * `film` is the film or show the option stands for (a song's film); `person` is the nominee's name
 * in the people categories. TMDB ids and the image come from ott-ingest; `href` is the ReelCast page.
 */
export type PollOption = {
  id: string;
  label: string;
  detail?: string;
  film: string;
  /** What `film` is on TMDB; null for podcasts, which TMDB doesn't list. */
  media: "movie" | "tv" | null;
  person: string | null;
  /** The film's or series' TMDB id. */
  tmdbId: number | null;
  personTmdbId: number | null;
  /** The person's photo, else the film's or series' poster; null for a title card. */
  image: string | null;
  /** The film's or series' poster alone. */
  poster: string | null;
  /** The person's ReelCast page, else the film's or series'. */
  href: string | null;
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
  /** Prefix of its polls' store keys, e.g. "oscars99". */
  key: string;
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

const slug = z.string().regex(/^[a-z0-9-]{1,120}$/);
const tmdbId = z.number().int().positive().nullable();
const tmdbUrl = z
  .string()
  .regex(/^https:\/\/image\.tmdb\.org\/t\/p\/[a-z0-9]+\/[A-Za-z0-9._-]+$/)
  .nullable();
const catalogOption = z.object({
  id: slug,
  label: z.string().min(1),
  detail: z.string().optional(),
  film: z.string(),
  media: z.enum(["movie", "tv"]).nullable(),
  person: z.string().nullable(),
  tmdbId,
  personTmdbId: tmdbId,
  image: tmdbUrl,
  poster: tmdbUrl,
});
const catalogPoll = z.object({
  id: slug,
  slug,
  category: z.string().min(1),
  question: z.string().min(1),
  winner: z.string().nullable(),
  options: z.array(catalogOption),
});
/** ott-ingest's catalog response, `data`: every award in its set order. */
export const pollCatalogData = z.array(
  z.object({
    id: slug,
    key: z.string().regex(/^[a-z0-9]{1,20}$/),
    name: z.string(),
    event: z.string(),
    mode: z.enum(["winner", "nominee"]),
    tagline: z.string(),
    description: z.string(),
    closesAt: z.string().refine((value) => !Number.isNaN(Date.parse(value))),
    closesLabel: z.string(),
    shortDate: z.string(),
    sections: z.array(z.object({ name: z.string(), polls: z.array(catalogPoll) })),
  }),
);
export type PollCatalogData = z.infer<typeof pollCatalogData>;

function withHref(option: z.infer<typeof catalogOption>): PollOption {
  const href =
    option.person && option.personTmdbId
      ? personPath(option.personTmdbId, option.person)
      : option.media && option.tmdbId
        ? titlePath(option.media, option.tmdbId, option.film)
        : null;
  const { detail, ...rest } = option;
  return detail === undefined ? { ...rest, href } : { ...rest, detail, href };
}

export type PollCatalog = {
  awards: Award[];
  polls: Poll[];
  getAward(id: string): Award | null;
  /** A poll by its store key ("gg84-best-director"). */
  getPoll(id: string): Poll | null;
  getAwardPoll(award: string, slug: string): Poll | null;
  getPollByCode(code: string): Poll | null;
};

/** Shapes the catalog for pages: polls know their award and section, options their ReelCast page. */
export function buildCatalog(data: PollCatalogData): PollCatalog {
  const awards: Award[] = data.map((award) => {
    const sections = award.sections.map((section) => ({
      name: section.name,
      polls: section.polls.map((poll): Poll => ({
        ...poll,
        award: award.id,
        section: section.name,
        options: poll.options.map(withHref),
      })),
    }));
    return { ...award, sections, polls: sections.flatMap((s) => s.polls) };
  });
  const polls = awards.flatMap((a) => a.polls);
  const awardById = new Map(awards.map((a) => [a.id, a]));
  const byId = new Map(polls.map((p) => [p.id, p]));
  const byCode = new Map(polls.map((p) => [shortCode(p.id), p]));
  return {
    awards,
    polls,
    getAward: (id) => awardById.get(id) ?? null,
    getPoll: (id) => byId.get(id) ?? null,
    getAwardPoll: (award, slug) => awardById.get(award)?.polls.find((p) => p.slug === slug) ?? null,
    getPollByCode: (code) => byCode.get(code) ?? null,
  };
}

export const awardPath = (award: AwardId) => `/polls/${award}`;
export const pollPath = (poll: Pick<Poll, "award" | "slug">) => `/polls/${poll.award}/${poll.slug}`;

/**
 * A poll's short share link, "/p/{code}": five base-36 characters hashed (FNV-1a) from the poll id,
 * so a link keeps working for as long as the poll id does and needs no store of its own. A test
 * checks that no two polls in the catalog share a code.
 */
export function shortCode(pollId: string): string {
  let hash = 0x811c9dc5;
  for (const char of pollId) {
    hash ^= char.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36).padStart(7, "0").slice(-5);
}
export const shortPath = (poll: Pick<Poll, "id">) => `/p/${shortCode(poll.id)}`;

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

/** Share images, drawn by ott-api from the poll and its posters (ott-ingest's src/polls/images/). */
export type PollImageFormat = "link" | "post" | "story";
export const POLL_IMAGE_SIZES: Record<PollImageFormat, { width: number; height: number }> = {
  link: { width: 1200, height: 630 },
  post: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
};
export const POLL_IMAGE_BASE = "https://ott-api.therama.dev/api/v1/polls/images";
/** The image's file name, the same on ott-api as on the old /og/polls/ path. */
export const pollImageFile = (name: string, format: PollImageFormat = "link", results = false) =>
  `${name}${results ? "-results" : ""}${format === "link" ? "" : `-${format}`}.jpg`;
/**
 * `name` is a poll id, an award id, or "index" for the hub. With `results`, a poll's image is a
 * snapshot of the vote as it stands; `version` (the vote count) makes a fresh copy past any cache.
 * Absolute, because ott-api draws the images whatever hosts this app.
 */
export const pollImageUrl = (
  name: string,
  format: PollImageFormat = "link",
  results?: { version?: number },
) =>
  `${POLL_IMAGE_BASE}/${pollImageFile(name, format, !!results)}` +
  (results?.version !== undefined ? `?v=${results.version}` : "");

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
