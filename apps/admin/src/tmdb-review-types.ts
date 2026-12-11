export const reviewStatusLabels = { pending: "Pending", approved: "Approved", rejected: "Rejected", abstained: "Abstained" } as const;
export const queueFilterLabels = { pending: "Pending", resolved: "All resolved", approved: "Approved", rejected: "Rejected", abstained: "Abstained" } as const;
type ReviewStatus = keyof typeof reviewStatusLabels;
export type QueueFilter = keyof typeof queueFilterLabels;
export type MatchingSearch = { status?: QueueFilter };
export function parseMatchingSearch(search: Record<string, unknown>): MatchingSearch {
  const status = (Object.keys(queueFilterLabels) as QueueFilter[]).find((value) => value === search["status"]);
  return status && status !== "pending" ? { status } : {};
}

export type ReviewSummary = {
  reviewId: string; queryTitle: string; version: string; status: ReviewStatus; generatedAt: string; reviewedAt: string | null;
  currentTmdbId: number | null; currentTmdbTitle: string | null; currentConfidence: number | null;
  mappingStatus: string; suggestedTmdbId: number | null; suggestedTmdbTitle: string | null;
};

export type Candidate = {
  id: number; title: string; originalTitle?: string; releaseDate?: string | null; originalLanguage?: string;
  popularity?: number; score?: number;
};

export type ReviewDetail = ReviewSummary & {
  rationale: string; provider: string; model: string; candidates: Candidate[];
  inputEvidence: { language: string | null; releaseDate: string | null } | null;
};
export const tmdbQueue = "/v2/operations/tmdb-matching" as const;
export const tmdbEndpoint = "v2/operations/tmdb-matching";
export const tmdbQueueKey = ["admin", "tmdb-reviews"] as const;
export const tmdbReviewKey = (id: string) => ["admin", "tmdb-review", id] as const;
