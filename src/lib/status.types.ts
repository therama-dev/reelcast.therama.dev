/** Shapes from ott-api's /api/v1/announcements/stats and /api/v1/ingest/runs (see ott-ingest's openapi.yaml). */

export type AiQueue = {
  due: number;
  later: number;
  failed: number;
  oldestDueSince: string | null;
  lastAnalysedAt: string | null;
  analysedLastHour: number;
  claudeDailyLimit: number;
  sweepIntervalSeconds: number;
};

export type DailyKeyMetric = {
  day: string;
  provider: "ollama" | "deepseek" | "gemini" | "claude" | string;
  key: string;
  tasksStarted: number;
  requests: number;
  errors: number;
  failures: number;
  errorPercent: number;
  failurePercent: number;
  pipelines: string[];
};

export type ConfiguredAiKey = {
  provider: "ollama" | "deepseek" | "gemini" | "claude" | string;
  key: string;
  pipelines: string[];
  tasksStarted: number;
  requests: number;
  errors: number;
  failures: number;
};

export type HourlyProcessingRow = {
  day: string;
  hour: number;
  discovered: number;
  analyzed: number;
};

export type AnnouncementStats = {
  queue: AiQueue;
  analysedTodayUtc: { ollama?: number; claude: number; gemini: number; deepseek: number };
  announcementProviderOrder?: string[];
  ollamaModel?: string | null;
  configuredAiKeys?: ConfiguredAiKey[];
  geminiModelSequence?: string[];
  ottGeminiModelSequence?: string[];
  deepseekRetired?: boolean;
  tmdbSuggestions?: {
    lowConfidence: number;
    pending: number;
    approved: number;
    rejected: number;
    abstained: number;
  };
  dailyKeyMetrics?: DailyKeyMetric[];
  hourlyProcessingByDay?: HourlyProcessingRow[];
  deepseekKeysToday: { key: string; n: number; last_hour: number }[];
  bySource: { slug: string; n: number; newest: string | null }[];
  recentErrors: {
    id: string;
    title: string;
    status: "pending" | "failed";
    attempts: number;
    error: string;
    nextAttemptAt: string;
  }[];
  ottReleaseScraper?: OttReleaseScraperStatus | null;
};

export type OttReleaseScraperStatus = {
  latestRun: {
    id: string;
    trigger: string;
    status: "running" | "success" | "partial" | "failed" | string;
    startedAt: string;
    finishedAt: string | null;
    fromDate: string | null;
    toDate: string | null;
    sourcesTotal: number;
    articlesDiscovered: number;
    articlesScraped: number;
    releasesExtracted: number;
    releasesStored: number;
    tmdbMatched: number;
    conflicts: number;
    errors: number;
    deepseekRequests: number;
    deepseekRetries: number;
    claudeRequests: number;
    geminiRequests: number;
    error?: string | null;
    stats?: { sourceErrors?: Record<string, string>; ratingsRefreshed?: number } | null;
  } | null;
  sourceCoverage: {
    sourceKey: string;
    sourceName: string;
    authority: string;
    status: "running" | "success" | "partial" | "failed" | string;
    discovered: number;
    scraped: number;
    extracted: number;
    stored: number;
    tmdbMatched: number;
    conflicts: number;
    errors: number;
    error: string | null;
    finishedAt: string | null;
  }[];
  modelUsageLatestRun: {
    provider: string;
    key: string;
    requests: number;
    retries: number;
    failures: number;
  }[];
  ratingCoverage: {
    matchedTitles: number;
    ratedTitles: number;
    imdbRated: number;
    rottenTomatoesRated: number;
  };
};

export type IngestRun = {
  id: string;
  trigger: "cron" | "manual" | "cli";
  status: "running" | "success" | "partial" | "failed";
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
};

export type StatusResult = {
  stats: AnnouncementStats | null;
  runs: IngestRun[];
  fetchedAt: string;
  error?: string;
};

export type AnalyticsDays = "7" | "14" | "30" | "90" | "all";

export type PipelineTiming = {
  key: string;
  label: string;
  sampleSize: number;
  minSec: number | null;
  avgSec: number | null;
  medianSec: number | null;
  p95Sec: number | null;
  maxSec: number | null;
};

export type AnalyticsData = {
  windowDays: number | null;
  overview: {
    totalAnnouncements: number;
    ottAnnouncements: number;
    announcementsDone: number;
    announcementsFailed: number;
    announcementsPending: number;
    totalAiInputTokens: number;
    totalAiOutputTokens: number;
    totalOttReleases: number;
    ottMovies: number;
    ottTv: number;
    ottUpcoming: number;
    ottNeedsReview: number;
    nowShowingFilms: number;
    upcomingMovies: number;
    activeCities: number;
    totalNotificationsSent: number;
    totalTmdbMatched: number;
    totalRatedTitles: number;
  };
  announcements: {
    dailyTrend: { day: string; total: number; ott: number; done: number; failed: number }[];
    byCategory: { category: string; count: number; ottCount: number }[];
    bySource: {
      slug: string;
      name: string;
      publisher: string;
      isActive: boolean;
      total: number;
      ottCount: number;
      doneCount: number;
      failedCount: number;
      newest: string | null;
    }[];
    byAiProvider: {
      provider: string;
      model: string;
      count: number;
      inputTokens: number;
      outputTokens: number;
    }[];
    duplicates: { duplicateClusters: number; extraCopies: number };
  };
  ottReleases: {
    byPlatform: {
      platformKey: string;
      platformName: string;
      total: number;
      movies: number;
      tv: number;
      matched: number;
      upcoming: number;
    }[];
    byLanguage: { language: string; count: number }[];
    scrapeRuns: {
      id: string;
      trigger: string;
      status: string;
      startedAt: string;
      finishedAt: string | null;
      durationSec: number | null;
      articlesDiscovered: number;
      articlesScraped: number;
      releasesExtracted: number;
      releasesStored: number;
      tmdbMatched: number;
      conflicts: number;
      errors: number;
    }[];
    sourceContributions: {
      sourceKey: string;
      sourceName: string;
      authority: string;
      isActive: boolean;
      observations: number;
    }[];
  };
  theatrical: {
    byCity: { slug: string; name: string; nowShowing: number; upcoming: number }[];
    upcomingByStatus: { status: string; count: number }[];
    byLanguage: { language: string; nowShowing: number; upcoming: number }[];
    byGenre: { genre: string; count: number }[];
    dateChanges: { change: string; count: number }[];
    recentDateChanges: {
      title: string;
      city: string | null;
      oldDate: string | null;
      newDate: string | null;
      change: string;
      seenAt: string;
    }[];
  };
  enrichment: {
    tmdbMappings: { status: string; count: number; avgConfidence: number | null }[];
    tmdbSuggestions: { status: string; count: number }[];
    ratingsSummary: {
      movieRated: number;
      movieImdb: number;
      movieRt: number;
      movieAvgImdb: number | null;
      movieAvgRt: number | null;
      tvRated: number;
      tvImdb: number;
      tvRt: number;
      tvAvgImdb: number | null;
      tvAvgRt: number | null;
    };
    topRatedMovies: {
      tmdbId: number;
      title: string;
      imdbRating: number;
      imdbVotes: number | null;
      tomatometer: number | null;
      metacritic: number | null;
    }[];
  };
  notifications: {
    byEventType: {
      eventType: string;
      total: number;
      sent: number;
      pending: number;
      failed: number;
    }[];
    byDestination: {
      destination: string;
      total: number;
      sent: number;
      pending: number;
      failed: number;
      avgAttempts: number | null;
      lastSentAt: string | null;
    }[];
    dailyVolume: { day: string; slack: number; telegram: number; failed: number }[];
  };
  aiUsage: {
    dailyMetrics: {
      day: string;
      provider: string;
      tasksStarted: number;
      requests: number;
      errors: number;
      failures: number;
    }[];
    claudeDailyUsage: { day: string; requests: number }[];
  };
  timeAnalytics: {
    timings: PipelineTiming[];
    hourlyAnnouncements: {
      hour: number;
      published: number;
      discovered: number;
      analyzed: number;
    }[];
    hourlyNotifications: {
      hour: number;
      slack: number;
      telegram: number;
    }[];
    aiTokensDaily: {
      day: string;
      inputTokens: number;
      outputTokens: number;
      articles: number;
    }[];
    upcomingTimeline: {
      day: string;
      ottMovies: number;
      ottTv: number;
      theatrical: number;
    }[];
    dateChangesDaily: {
      day: string;
      count: number;
    }[];
    theatricalDuration: {
      activeCount: number;
      deactivatedCount: number;
      avgDaysInTheatres: number | null;
      medianDaysInTheatres: number | null;
      minDaysInTheatres: number | null;
      maxDaysInTheatres: number | null;
    } | null;
    pvrIngestRuns: {
      id: string;
      trigger: string;
      status: string;
      startedAt: string;
      finishedAt: string | null;
      durationSec: number | null;
    }[];
  };
};

export type AnalyticsResult = {
  analytics: AnalyticsData | null;
  fetchedAt: string;
  error?: string;
};

export type PublicStatsData = {
  windowDays: number | null;
  overview: {
    totalArticles: number;
    ottRelevantArticles: number;
    totalOttReleases: number;
    ottMovies: number;
    ottTv: number;
    ottUpcoming: number;
    nowShowingFilms: number;
    upcomingMovies: number;
    activeCities: number;
    totalRatedTitles: number;
  };
  ottReleases: {
    byPlatform: {
      platformKey: string;
      platformName: string;
      total: number;
      movies: number;
      tv: number;
      upcoming: number;
    }[];
    byLanguage: { language: string; count: number }[];
  };
  theatrical: {
    byCity: { slug: string; name: string; nowShowing: number; upcoming: number }[];
    byLanguage: { language: string; nowShowing: number; upcoming: number }[];
    byGenre: { genre: string; count: number }[];
  };
  news: {
    dailyTrend: { day: string; total: number; ott: number }[];
    byCategory: { category: string; count: number; ottCount: number }[];
    byPublisher: { slug: string; name: string; publisher: string; total: number; newest: string | null }[];
  };
  upcomingTimeline: {
    day: string;
    ottMovies: number;
    ottTv: number;
    theatrical: number;
  }[];
  ratings: {
    movieRated: number;
    movieAvgImdb: number | null;
    movieAvgRt: number | null;
    tvRated: number;
    tvAvgImdb: number | null;
    tvAvgRt: number | null;
    topRatedMovies: {
      tmdbId: number;
      title: string;
      imdbRating: number;
      imdbVotes: number | null;
      tomatometer: number | null;
      metacritic: number | null;
    }[];
  };
};

export type PublicStatsResult = {
  stats: PublicStatsData | null;
  fetchedAt: string;
  error?: string;
};

export type VisitorAnalyticsData = {
  windowDays: number | null;
  overview: {
    uniqueVisitors: number;
    totalPageviews: number;
    totalSessions: number;
    countriesCount: number;
    activeLast24h: number;
    newVisitors: number;
  };
  daily: { day: string; visitors: number; pageviews: number }[];
  byCountry: { country: string; visitors: number; pageviews: number }[];
  byCity: { city: string; country: string; visitors: number; pageviews: number }[];
  bySource: { source: string; visitors: number; pageviews: number }[];
  byDevice: { device: string; visitors: number; pageviews: number }[];
  byBrowser: { browser: string; visitors: number; pageviews: number }[];
  topPages: { path: string; visitors: number; pageviews: number }[];
  recentVisitors: {
    visitorId: string;
    country: string | null;
    city: string | null;
    region: string | null;
    deviceType: string | null;
    browser: string | null;
    os: string | null;
    firstUtmSource: string | null;
    lastPath: string | null;
    sessionCount: number;
    pageviewCount: number;
    firstSeenAt: string;
    lastSeenAt: string;
  }[];
};

export type VisitorAnalyticsResult = {
  visitors: VisitorAnalyticsData | null;
  fetchedAt: string;
  error?: string;
};

export type SocialHourlyRow = {
  day: string;
  hour: number;
  facebook: number;
  instagram: number;
  threads: number;
  bluesky: number;
  telegram: number;
  slack: number;
  discord?: number;
  mastodon?: number;
  total: number;
};

export type SocialAnalyticsData = {
  windowDays: number | null;
  configuredDestinations: string[];
  byDestination: {
    destination: string;
    sent: number;
    pending: number;
    failed: number;
    total: number;
    lastSentAt: string | null;
  }[];
  hourlyByDay: SocialHourlyRow[];
  recentDeliveries: {
    id: string;
    destination: string;
    eventType: string;
    status: string;
    attempts: number;
    lastError: string | null;
    postUrl?: string | null;
    sentAt: string | null;
    createdAt: string;
  }[];
  articleMatrix?: {
    eventKey: string;
    title: string;
    articleUrl: string;
    createdAt: string;
    queuedAt?: string | null;
    mediaKind?: "trailer" | "teaser" | "motion_poster" | "poster" | null;
    isFeaturePlus?: boolean;
    deliveries: Record<
      string,
      { status: string; postUrl: string | null; lastError: string | null } | undefined
    >;
  }[];
};

export type SocialAnalyticsResult = {
  social: SocialAnalyticsData | null;
  fetchedAt: string;
  error?: string;
};

export type Tone = "ok" | "warn" | "bad";

/** Working / idle / stuck. Stuck = items due while nothing was analysed for 15 min (or 3 sweeps, if longer). */
export function aiHealth(
  q: AiQueue,
  now = Date.now(),
): { label: string; tone: Tone; why?: string } {
  const stuckAfter = Math.max(15 * 60, 3 * (q.sweepIntervalSeconds || 120)) * 1000;
  const sinceLast = q.lastAnalysedAt ? now - Date.parse(q.lastAnalysedAt) : Infinity;
  const dueFor = q.oldestDueSince ? now - Date.parse(q.oldestDueSince) : 0;
  if (q.due > 0 && sinceLast > stuckAfter && dueFor > stuckAfter) {
    return {
      label: "Stuck",
      tone: "bad",
      why: `${q.due} articles are waiting and nothing has been analysed for ${
        q.lastAnalysedAt ? ago(q.lastAnalysedAt, now).replace(" ago", "") : "ever"
      }. Check the ott-ingest app logs or restart its container.`,
    };
  }
  if (q.due > 0) return { label: "Working", tone: "ok" };
  return { label: "Idle, queue empty", tone: "ok" };
}

export function ago(iso: string | null, now = Date.now()): string {
  if (!iso) return "never";
  const s = Math.round((now - Date.parse(iso)) / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 172800) return `${(s / 3600).toFixed(1).replace(".0", "")}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

export function until(iso: string, now = Date.now()): string {
  const s = Math.round((Date.parse(iso) - now) / 1000);
  if (s <= 0) return "now";
  if (s < 3600) return `in ${Math.round(s / 60)}m`;
  return `in ${(s / 3600).toFixed(1).replace(".0", "")}h`;
}
