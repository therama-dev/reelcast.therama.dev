export type City = { slug: string; name: string };

/** IMDb, Metacritic and Rotten Tomatoes scores (each null until published). */
export type FilmRatings = {
  imdbId: string | null;
  imdb: number | null;
  imdbVotes: number | null;
  metacritic: number | null;
  /** Rotten Tomatoes critics % (missing on older ott-api builds). */
  tomatometer?: number | null;
  /** Rotten Tomatoes audience % (missing on older ott-api builds). */
  popcornmeter?: number | null;
};

export type OttReleaseSource = {
  source: string;
  articleTitle: string;
  url: string;
  publishedAt: string | null;
  evidence: string;
  observedDate: string;
};

export type OttRelease = {
  id: string;
  title: string;
  mediaType: "movie" | "tv";
  season: string | null;
  platformKey: string;
  platformName: string;
  releaseDate: string;
  languages: string[];
  tmdbId: number | null;
  tmdbTitle: string | null;
  tmdbConfidence: number | null;
  tmdbMatchStatus: "matched" | "low_confidence" | "not_found";
  posterUrl: string | null;
  backdropUrl: string | null;
  ratings: FilmRatings | null;
  needsReview: boolean;
  sources: OttReleaseSource[];
  conflictingDates: string[];
};

export type Film = {
  filmId: string;
  title: string;
  releaseDate: string | null;
  languages: string[];
  trailerUrl: string | null;
  posterVertical: string | null;
  posterHorizontal: string | null;
  genres: string[];
  certificate: string | null;
  durationMin: number | null;
  cities: string[];
  status?: "upcoming" | "released" | "dropped";
  /** Missing on older ott-api builds. */
  ratings?: FilmRatings | null;
};

export type ListResult<T> = { data: T[]; error?: string };

export type AnnouncementTitle = {
  title: string;
  kind: "movie" | "series" | string | null;
  platform: { slug: string; name: string } | null;
  platformText: string | null;
  releaseDate: string | null;
  dateText: string | null;
  languages: string[];
};

export type AnnouncementActor = {
  tmdbId: number;
  name: string;
  mentionName: string;
  profilePath: string | null;
  confidence: number;
};

export type ActorProfile = {
  tmdbId: number;
  name: string;
  knownForDepartment: string | null;
  popularity: number;
  profilePath: string | null;
  biography: string | null;
  knownForTitles: string[];
};

export type ActorAnnouncementsResult = {
  actor: ActorProfile | null;
  total: number;
  data: Announcement[];
  error?: string;
};

export type AnnouncementTag = "ott" | "theatrical" | "trailer" | "poster" | "casting";

export type Announcement = {
  id: string;
  title: string;
  source_url: string;
  featured?: boolean;
  featured_topics?: ("avengers-doomsday" | "ott-roundup")[];
  featured_priority?: number;
  editorial_sections?: ("featured" | "ott" | "theatrical" | "casting" | "box_office")[];
  editorial?: {
    body: string; ctaLabel: string | null; ctaUrl: string | null;
    source?: { name: string; url: string; publishedAt: string | null };
  };
  media_kind?: "trailer" | "teaser" | "motion_poster" | "poster" | null;
  published_at: string;
  source_name: string;
  publisher: string;
  duplicate_count: number;
  image_url: string | null;
  fallback_image_url?: string | null;
  image_source?: string | null;
  ai: {
    status: "pending" | "done" | string;
    isOtt: boolean | null;
    category: string | null;
    tag?: AnnouncementTag | null;
    summary: string | null;
    titles: AnnouncementTitle[];
    actors?: AnnouncementActor[];
    provider?: string | null;
    model?: string | null;
    modelName?: string | null;
    analyzedAt?: string | null;
  };
};

export function isOttRoundup(article: Announcement): boolean {
  return article.featured_topics?.includes("ott-roundup") === true;
}

export function isFeaturedArticle(article: Announcement): boolean {
  return (
    article.featured === true &&
    (article.featured_topics?.length === 0 ||
      isOttRoundup(article) ||
      article.featured_topics?.includes("avengers-doomsday") === true)
  );
}

export type PublishedArticleVideo = {
  revision: string;
  placement: "after-summary" | "after-title";
  videoUrl: string;
  posterUrl: string;
  captionsUrl: string;
  transcript: string;
  language: string;
  duration: number;
};

export type BoxOfficeMarket = "domestic" | "worldwide";

export type BoxOfficeEntry = {
  rank: number;
  prevRank: number | null;
  title: string;
  mojoUrl: string;
  weekendGross: string | null;
  changePct: string | null;
  theaters: string | null;
  perTheaterAvg: string | null;
  totalGross: string;
  domesticGross?: string | null;
  internationalGross?: string | null;
  weeksInRelease: number | null;
  distributor: string | null;
  isNew: boolean;
};

export type BoxOfficeChart = {
  market: BoxOfficeMarket;
  periodLabel: string;
  source: "box_office_mojo";
  sourceUrl: string;
  updatedAt: string;
  entries: BoxOfficeEntry[];
};

export type CinemaIpWindowStats = {
  shows: number;
  theatres: number;
  tickets_sold: number;
  seats: number;
  occupancy_pct: number;
  gross_revenue: number;
  net_revenue: number;
};

export type CinemaIpDailyPoint = CinemaIpWindowStats & {
  date: string;
};

export type CinemaIpChartMovie = {
  rank: number;
  cpid: number;
  title: string;
  release_date: string | null;
  window: CinemaIpWindowStats;
  daily: CinemaIpDailyPoint[];
};

export type CinemaIpChart = {
  region: string;
  currency: string;
  days: number;
  as_of: string;
  window_start: string;
  count: number;
  movies: CinemaIpChartMovie[];
};

export type CinemaIpCredit = {
  person_id: number;
  name: string;
  role: string;
  role_type: string;
  character_name: string | null;
  is_lead: boolean;
};

export type CinemaIpMovieDetail = {
  cpid: number;
  title: string;
  release_date: string | null;
  languages: string[];
  genres: string[];
  runtime_minutes: number | null;
  certification: string | null;
  synopsis: string | null;
  in_theatres: boolean;
  in_ott: boolean;
  youtube_trailer_ids: string[];
  youtube_teaser_ids: string[];
  credits: CinemaIpCredit[];
};
