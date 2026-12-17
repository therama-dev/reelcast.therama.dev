/**
 * Exact TMDB matches for every poll nominee: the film or series it stands for and, in the acting,
 * directing and other people categories, the person. tmdb-map.gen.ts is written once by
 * scripts/map-awards-tmdb.ts with the TMDB key and checked in, so pages show posters and photos
 * without a lookup. Rerun the script when the nominee lists change (the Oscar nominations on
 * January 21, 2027). TMDB_PINS settles a name TMDB has more than one exact match for.
 */
import { TMDB_MAP } from "./tmdb-map.gen";

export type TmdbKind = "movie" | "tv" | "person";
/** `path` is the poster (films and series) or profile photo (people), relative to TMDB's image host. */
export type TmdbEntry = { id: number; name: string; path: string | null };
export type TmdbMap = {
  generatedAt: string | null;
} & Record<TmdbKind, Record<string, TmdbEntry>>;

export { TMDB_MAP };

/** Hand-checked ids for names with several exact matches on TMDB, as "kind:name". */
export const TMDB_PINS: Readonly<Record<string, number>> = {};

export const tmdbImage = (path: string, size = "w500") =>
  `https://image.tmdb.org/t/p/${size}${path}`;
