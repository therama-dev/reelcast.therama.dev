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
  /** Set for confident matches; the film then has a page at /movie/{tmdbId}-{slug}. */
  tmdbId?: number | null;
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

export type EditorialMedia = {
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
  credit: string | null;
  cover: boolean;
};

export type Announcement = {
  id: string;
  title: string;
  source_url: string;
  featured?: boolean;
  featured_topics?: ("avengers-doomsday" | "ott-roundup")[];
  featured_priority?: number;
  award_tags?: AwardTopic[];
  editorial_sections?: ("featured" | "ott" | "theatrical" | "casting" | "box_office")[];
  /** True for articles ReelCast wrote itself. */
  original?: boolean;
  editorial?: {
    body: string; ctaLabel: string | null; ctaUrl: string | null;
    media?: EditorialMedia[];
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

export function isOriginal(article: Pick<Announcement, "original">): boolean {
  return article.original === true;
}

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

export type IndiaLeaderboardEntry = {
  rank: number;
  prevRank: number | null;
  rankDelta: number | null;
  cpid: number;
  title: string;
  releaseDate: string | null;
  dayNumber: number | null;
  language: string | null;
  posterUrl: string | null;
  todayGross: number;
  ydayGross: number | null;
  vsYdayPct: number | null;
  seatsFilledPct: number;
  totalGross: number;
  totalNet: number;
  shows: number;
  theatres: number;
  hasDetails?: boolean;
};

export type IndiaBoxOfficeQuota = {
  unitsRemainingMonth: number | null;
  unitsLimitMonth: number | null;
  unitsResetAt: string | null;
  daysRemaining: number | null;
  chartsReserveUnits: number | null;
  chartsAllowed: boolean;
  detailsFetchAllowed: boolean;
};

export type IndiaLeaderboardResponse = {
  asOf: string | null;
  currency: "INR";
  totalCount: number;
  quota?: IndiaBoxOfficeQuota;
  entries: IndiaLeaderboardEntry[];
};

export type IndiaModalDailyRow = {
  dayNumber: number | null;
  date: string;
  gross: number;
  net: number;
  changePct: number | null;
  tickets: number;
  occupancyPct: number;
  shows: number;
  theatres: number;
  seats: number;
  avgTicket: number | null;
  isWeekend: boolean;
};

export type IndiaModalWeekRow = {
  weekNumber: number;
  startDate: string;
  endDate: string;
  daysCount: number;
  gross: number;
};

export type CinemaIpCredit = {
  person_id: number;
  name: string;
  role: string;
  role_type: string;
  character_name: string | null;
  is_lead: boolean;
};

export type IndiaMovieModalData = {
  cpid: number;
  title: string;
  releaseDate: string | null;
  dayNumber: number | null;
  currentRank: number | null;
  asOf: string | null;
  languages: string[];
  genres: string[];
  runtimeMinutes: number | null;
  certification: string | null;
  synopsis: string | null;
  credits: CinemaIpCredit[];
  posterUrl: string | null;
  backdropUrl: string | null;
  budgetUsd: number | null;
  totalGross: number;
  totalNet: number;
  netCoveragePct: number;
  latestDayGross: number | null;
  latestDayDate: string | null;
  latestDayChangePct: number | null;
  openingDay: { gross: number; date: string } | null;
  openingWeekend: { gross: number; daysCount: number } | null;
  bestDay: { gross: number; date: string; dayNumber: number | null } | null;
  totalTickets: number;
  totalShows: number;
  avgShowsPerDay: number;
  totalSeats: number;
  seatsFilledPct: number;
  avgTicket: number | null;
  weeks: IndiaModalWeekRow[];
  daily: IndiaModalDailyRow[];
};

export type AwardTopic = "oscars" | "golden-globes";

export type AwardNominee = { name: string; work?: string; detail?: string; winner?: boolean };
export type AwardCategory = { group: "film" | "tv" | "podcast"; name: string; nominees: AwardNominee[] };
export type AwardEvent = {
  slug: AwardTopic;
  name: string;
  edition: string;
  stage: "shortlists" | "nominations" | "winners";
  stageDate: string;
  nominationsDate: string;
  ceremonyDate: string;
  source: { name: string; url: string };
  categories: AwardCategory[];
};
