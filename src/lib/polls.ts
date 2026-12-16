/**
 * Reader polls built on the 99th Oscars shortlists. Pure data and helpers, safe on the server and
 * the client. Source: the Academy's announcement of the shortlists in 12 award categories,
 * published December 15, 2026.
 */
import { z } from "zod";
import { slugify } from "@/lib/seo";
import { POLL_FILM_TMDB } from "./poll-films";

/** `film` is the film the option stands for (a song's film); `tmdbId` is null when unmatched. */
export type PollOption = {
  id: string;
  label: string;
  detail?: string;
  film: string;
  tmdbId: number | null;
};
export type Poll = {
  slug: string;
  category: string;
  question: string;
  options: PollOption[];
};

export const POLL_EVENT = "99th Oscars";
export const POLL_SHORTLIST_DATE = "December 15, 2026";
export const POLL_NOMINATIONS_DATE = "January 21, 2027";

type RawOption = string | [label: string, detail: string];

function option(raw: RawOption): PollOption {
  const [label, detail] = typeof raw === "string" ? [raw, undefined] : raw;
  const film = detail?.startsWith("from ") ? detail.slice(5) : label;
  return {
    id: slugify(detail ? `${label} ${detail}` : label),
    label,
    ...(detail ? { detail } : {}),
    film,
    tmdbId: POLL_FILM_TMDB[film] ?? null,
  };
}

function poll(category: string, question: string, options: RawOption[]): Poll {
  return { slug: slugify(category), category, question, options: options.map(option) };
}

export const polls: Poll[] = [
  poll("Animated Short Film", "Which animated short deserves the Oscar?", [
    "Apart",
    "Because Today Is Saturday",
    "Danse Macabre",
    "Daughters of the Late Colonel",
    "18 Months",
    "The End",
    "Gauze",
    "God Is Shy",
    "Living with a Visionary",
    "Paper Trail",
    "Pigeons",
    "Please",
    "Saba",
    "The Undying Pain of Existence",
    "When the Sea Was Calm",
  ]),
  poll("Casting", "Which film has the best casting?", [
    "Being Heumann",
    "Clarissa",
    "Club Kid",
    "The Debut",
    "Elsinore",
    "Fjord",
    "I Play Rocky",
    "La Bola Negra",
    "The Odyssey",
    "Wild Horse Nine",
  ]),
  poll("Cinematography", "Which film has the best cinematography?", [
    "All of a Sudden",
    "The Bride!",
    "Digger",
    "Disclosure Day",
    "Dune: Part Three",
    "Fatherland",
    "Fjord",
    "The Further Mis-Adventures of Cliff Booth",
    "La Bola Negra",
    "The Odyssey",
    "Paper Tiger",
    "Primetime",
    "Project Hail Mary",
    "Queen at Sea",
    "Rose",
    "Werwulf",
    "Wild Horse Nine",
    "Wildwood",
    "You Can See Everything",
    "Your Mother Your Mother Your Mother",
  ]),
  poll("Documentary Feature Film", "Which documentary feature deserves the Oscar?", [
    "American Doctor",
    "Ask E. Jean",
    "The Bend in the River",
    "Birds of War",
    "14th",
    "A Fox under a Pink Moon",
    "Musk",
    "NAZA",
    "Once upon a Time in Harlem",
    "One in a Million",
    "Rehearsals for a Revolution",
    "Remake",
    "Steal This Story, Please!",
    "To Hold a Mountain",
    "You Can See Everything",
  ]),
  poll("Documentary Short Film", "Which documentary short deserves the Oscar?", [
    "Allies in Exile",
    "The Baddest Speechwriter of All",
    "The Boys and the Bees",
    "A Derailment",
    "Free Joan Little",
    "The Hotline",
    "Listen",
    "A Month in Minnesota",
    "One Last Order",
    "An Open Field",
    "Outposts: Nothing Here Is Yours",
    "Some Kind of Refuge",
    "They're Here",
    "The Tuners",
    "Water Cooler",
  ]),
  poll("International Feature Film", "Which international feature deserves the Oscar?", [
    ["Adult Supervision", "Sweden"],
    ["All of a Sudden", "Japan"],
    ["Ben'Imana", "Rwanda"],
    ["Coward", "Belgium"],
    ["The Dreamed Adventure", "Bulgaria"],
    ["Fatherland", "Poland"],
    ["Filipiñana", "Philippines"],
    ["Fjord", "Romania"],
    ["La Bola Negra", "Spain"],
    ["Minotaur", "France"],
    ["Once upon a Time in the Middle East", "China"],
    ["Possible Love", "South Korea"],
    ["Rehearsals for a Revolution", "United Kingdom"],
    ["Rose", "Austria"],
    ["Woman Unknown", "Denmark"],
  ]),
  poll("Live Action Short Film", "Which live action short deserves the Oscar?", [
    "Agapito",
    "Agnès",
    "Callback",
    "Close Your Eyes Hind",
    "Coyotes",
    "The Dragon Letter",
    "A Family Woman",
    "Flesh Impact",
    "For the Opponents",
    "Getar Hero",
    "I Will Be Alright",
    "Jazz Infernal",
    "Kiloran Bay",
    "Trio",
    "We Were Here",
  ]),
  poll("Makeup and Hairstyling", "Which film has the best makeup and hairstyling?", [
    "The Bride!",
    "Digger",
    "Dune: Part Three",
    "Ebenezer",
    "Fatherland",
    "The Further Mis-Adventures of Cliff Booth",
    "Michael",
    "The Odyssey",
    "Werwulf",
    "Wicker",
  ]),
  poll("Original Score", "Which film has the best original score?", [
    "Artificial",
    "Coyote vs. Acme",
    "The Debut",
    "Digger",
    "Disclosure Day",
    "Dune: Part Three",
    "The Eyes of Ghana",
    "The Invite",
    "La Bola Negra",
    "Obsession",
    "The Odyssey",
    "Project Hail Mary",
    "Tenzing",
    "Toy Story 5",
    "Wicker",
    "Wild Horse Nine",
    "Wildwood",
    "Wuthering Heights",
    "You Can See Everything",
    "Your Mother Your Mother Your Mother",
  ]),
  poll("Original Song", "Which song deserves the Oscar for Original Song?", [
    ["The Saddest Song", "from Artificial"],
    ["Your God Is Sleeping", "from Behemoth!"],
    ["By Any Means", "from By Any Means"],
    ["This City May Have Chewed Me Up (But It Hasn't Spit Me Out)", "from The Debut"],
    ["Runway", "from The Devil Wears Prada 2"],
    ["My Cross To Bear", "from Gregg Allman: The Music of My Soul"],
    ["Draw You Out", "from The Hunger Games: Sunrise on the Reaping"],
    ["La Nieve", "from La Bola Negra"],
    ["What Lies With You", "from Linda Perry: Let It Die Here"],
    ["One Right Here", "from Maserati: The Brothers"],
    ["When I'm Home", "from The Odyssey"],
    ["I Knew It, I Knew You", "from Toy Story 5"],
    ["The Better Part Of Bravery", "from Wildwood"],
    ["House", "from Wuthering Heights"],
    ["Now I'm Listening", "from Your Mother Your Mother Your Mother"],
  ]),
  poll("Sound", "Which film has the best sound?", [
    "Behemoth!",
    "Digger",
    "Disclosure Day",
    "Dune: Part Three",
    "The Further Mis-Adventures of Cliff Booth",
    "Michael",
    "The Odyssey",
    "Project Hail Mary",
    "Spider-Man: Brand New Day",
    "Tuner",
  ]),
  poll("Visual Effects", "Which film has the best visual effects?", [
    "Digger",
    "Dune: Part Three",
    "Godzilla Minus Zero",
    "Heart of the Beast",
    "The Odyssey",
    "Project Hail Mary",
    "The Sheep Detectives",
    "Spider-Man: Brand New Day",
    "Star Wars: The Mandalorian and Grogu",
    "Wildwood",
  ]),
];

const bySlug = new Map(polls.map((p) => [p.slug, p]));
export const getPoll = (slug: string) => bySlug.get(slug) ?? null;
export const pollPath = (slug: string) => `/polls/${slug}`;
/** Share images, drawn on request from the poll and its posters (see poll-image.server.tsx). */
export type PollImageFormat = "link" | "post" | "story";
export const POLL_IMAGE_SIZES: Record<PollImageFormat, { width: number; height: number }> = {
  link: { width: 1200, height: 630 },
  post: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
};
export const pollImagePath = (slug: string, format: PollImageFormat = "link") =>
  `/og/polls/${slug}${format === "link" ? "" : `-${format}`}.jpg`;

const count = z.number().int().nonnegative();
export const pollResults = z.object({
  poll: z.string(),
  counts: z.record(z.string(), count),
  total: count,
  myVote: z.string().nullable(),
});
export type PollResults = z.infer<typeof pollResults>;

/** Share of the vote as a whole percent; 0 when nobody has voted. */
export function percent(votes: number, total: number): number {
  return total > 0 ? Math.round((votes / total) * 100) : 0;
}
