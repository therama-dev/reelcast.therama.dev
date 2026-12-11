export const catalogLabels = { ott: "OTT", theatrical: "Theatrical" } as const;
export const ratingLabels = { imdb: "IMDb", tomatometer: "Tomatometer", popcornmeter: "Popcornmeter", metacritic: "Metacritic" } as const;
export const metadataLabels = {
  tmdb: "Confirmed TMDB match", poster: "Poster", releaseDate: "Release date", languages: "Languages",
  genres: "Genres", runtime: "Runtime", certificate: "Certification",
} as const;
export const gapLabels = { ratings: "Any missing score", metadata: "Any missing metadata", ...ratingLabels, ...metadataLabels } as const;
export const theaterStateLabels = { now_showing: "Now showing", upcoming: "Upcoming", released: "Released" } as const;
export const ratingStatusLabels = {
  awaiting_match: "Waiting for a confirmed TMDB match", unchecked: "No rating check recorded",
  checked: "Rating check recorded", error: "Rating lookup error recorded",
} as const;
export type Catalog = keyof typeof catalogLabels;
export type CoverageSearch = { catalog?: Catalog; gap?: keyof typeof gapLabels; q?: string };
export const coverageRoutePath = "/v2/catalog/coverage" as const;
export const coverageEndpoint = "v2/catalog/coverage";

export function parseCoverageSearch(search: Record<string, unknown>): CoverageSearch {
  const gap = (Object.keys(gapLabels) as NonNullable<CoverageSearch["gap"]>[]).find((key) => key === search["gap"]);
  const q = typeof search["q"] === "string" ? search["q"].trim() : "";
  return {
    ...(search["catalog"] === "theatrical" && { catalog: "theatrical" as const }),
    ...(gap && { gap }),
    ...(q && q.length <= 120 && { q }),
  };
}

export function coverageParams(search: CoverageSearch) {
  const params = new URLSearchParams();
  if (search.catalog) params.set("catalog", search.catalog);
  if (search.gap) params.set("gap", search.gap);
  if (search.q) params.set("q", search.q);
  return params;
}

export type CoverageRow = {
  id: string; catalog: Catalog; title: string; mediaType: "movie" | "tv"; season: string | null;
  platformName: string | null; releaseState: keyof typeof theaterStateLabels | null; releaseDate: string | null;
  ratingGaps: (keyof typeof ratingLabels)[]; metadataGaps: (keyof typeof metadataLabels)[];
  ratingStatus: keyof typeof ratingStatusLabels;
};

export type CoverageDetail = CoverageRow & Record<keyof typeof ratingLabels, number | null> & {
  tmdbId: number | null; tmdbTitle: string | null; tmdbConfidence: number | null; matchReviewId: string | null;
  matchStatus: string; imdbId: string | null; ratingsFetchedAt: string | null; hasPoster: boolean;
  languages: string[]; genres: string[] | null; runtimeMin: number | null; certificate: string | null;
  dateNeedsReview: boolean; lastSeenAt: string;
  observations: { source: string; articleTitle: string; observedDate: string }[];
  cities: { city: string; phase: keyof typeof theaterStateLabels; releaseDate: string | null }[];
};

export type CoveragePage = {
  data: CoverageRow[]; nextCursor: string | null;
  counts: { total: number; eligible: number; missingRatings: number; missingMetadata: number };
};

export function catalogContext(row: CoverageRow) {
  return row.releaseState ? theaterStateLabels[row.releaseState] :
    [row.platformName, row.mediaType === "tv" ? "Series" : "Movie", row.season && "Season " + row.season].filter(Boolean).join(" · ");
}
