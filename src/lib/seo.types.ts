import type { FilmRatings } from "./movies.types";
import type { MediaType } from "./seo";

/** A film or series page, from the backend's /api/v1/titles/{mediaType}/{tmdbId}. */
export type TitlePage = {
  mediaType: MediaType;
  tmdbId: number;
  title: string;
  originalTitle: string | null;
  overview: string | null;
  tagline: string | null;
  releaseDate: string | null;
  endDate: string | null;
  status: string | null;
  runtimeMin: number | null;
  genres: string[];
  languages: string[];
  certificate: string | null;
  posterUrl: string | null;
  backdropUrl: string | null;
  imdbId: string | null;
  trailerUrl: string | null;
  numberOfSeasons: number | null;
  numberOfEpisodes: number | null;
  cast: { tmdbId: number; name: string; character: string | null; profilePath: string | null }[];
  crew: { tmdbId: number; name: string; job: string }[];
  ratings: FilmRatings | null;
  theatrical: {
    nowShowing: { slug: string; name: string }[];
    comingSoon: {
      releaseDate: string | null;
      cities: { slug: string; name: string; releaseDate: string | null }[];
    } | null;
  } | null;
  streaming: {
    platformKey: string;
    platformSlug: string | null;
    platformName: string;
    releaseDate: string;
    season: string | null;
    languages: string[];
  }[];
  articles: {
    id: string;
    title: string;
    publishedAt: string | null;
    imageUrl: string | null;
    sourceName: string;
  }[];
  updatedAt: string | null;
};

/** A person page, from /api/v1/people/{tmdbId}. */
export type PersonPage = {
  tmdbId: number;
  name: string;
  biography: string | null;
  birthday: string | null;
  deathday: string | null;
  placeOfBirth: string | null;
  knownForDepartment: string | null;
  profilePath: string | null;
  profileUrl: string | null;
  alsoKnownAs: string[];
  imdbId: string | null;
  articleCount: number;
  filmography: {
    mediaType: MediaType;
    tmdbId: number;
    title: string;
    role: "cast" | "crew";
    character: string | null;
    job: string | null;
    releaseDate: string | null;
    posterUrl: string | null;
  }[];
  knownFor: { mediaType: MediaType; title: string; year: string | null }[];
};

export type PlatformTitle = {
  mediaType: MediaType;
  tmdbId: number | null;
  title: string;
  season: string | null;
  releaseDate: string;
  languages: string[];
  posterUrl: string | null;
};

/** A platform page, from /api/v1/ott-platforms/{slug}/titles. */
export type PlatformPage = {
  platform: {
    name: string;
    slug: string;
    website: string | null;
    logoUrl: string | null;
    category: string;
    contentLanguages: string[];
    status: string;
    indiaAvailable: boolean;
  };
  upcoming: PlatformTitle[];
  recent: PlatformTitle[];
  otherPlatforms: { slug: string; name: string }[];
};

/** Server-function result: data, or why there is none. `notFound` means a real 404, not an outage. */
export type PageResult<T> = { data: T | null; notFound?: boolean; error?: string };

export type SitemapEntry = { id: string; name: string; lastmod: string | null };
