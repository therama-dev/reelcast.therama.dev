import { matches } from "./report-period";

export const actorStatusLabels = { ambiguous: "Ambiguous", unmatched: "Unmatched", verified: "Verified" } as const;
export const actorFilters = { ...actorStatusLabels, all: "All statuses" } as const;
export const actorScoreLabels = {
  nameSimilarity: "Name similarity", titleOverlap: "Credit overlap", department: "Department",
  popularity: "Popularity", language: "Language", semantic: "Semantic similarity",
} as const;
export const actorReasons = {
  no_candidates: "The lookup returned no candidates.",
  clear_lead: "The top score met the verification threshold and led the remaining candidates.",
  credit_overlap: "The top score met the verification threshold and had strong credit overlap.",
  close_scores: "The leading scores were too close for automatic verification.",
  below_auto_tag: "The top score qualified for review and fell below the automatic verification threshold.",
  below_review: "The top score fell below the review threshold.",
} as const;

export type ActorSearch = { status?: keyof typeof actorFilters; q?: string; minConfidence?: number };
export function parseActorSearch(search: Record<string, unknown>): ActorSearch {
  const status = (Object.keys(actorFilters) as NonNullable<ActorSearch["status"]>[]).find((entry) => entry === search["status"]);
  const q = typeof search["q"] === "string" ? search["q"].trim() : "";
  const rawMinimum = search["minConfidence"];
  const minimum = typeof rawMinimum === "number" ? rawMinimum : matches(/^(?:100|[0-9]{1,2})$/, rawMinimum) ? Number(rawMinimum) : NaN;
  return {
    ...(status && status !== "ambiguous" && { status }),
    ...(q && q.length <= 120 && { q }),
    ...(Number.isInteger(minimum) && minimum >= 0 && minimum <= 100 && { minConfidence: minimum }),
  };
}

export type ActorRow = {
  id: string; mentionName: string; status: keyof typeof actorStatusLabels; confidence: number; extractor: string;
  createdAt: string; announcementId: string; announcementTitle: string; sourceSlug: string;
  candidateId: number | null; candidateName: string | null;
};
export type ActorScores = Partial<Record<keyof typeof actorScoreLabels | "total", number | null>>;
type ActorProfile = { department: string | null; aliases: string[]; credits: string[]; languages: string[] };
export type ActorEvidence = {
  recordedAt: string; query: string; origin: "cache" | "tmdb"; reason: keyof typeof actorReasons;
  expectedLanguages: string[]; extractedTitles: { title: string; languages: string[] }[];
  thresholds: { autoTag: number; review: number; minMargin: number };
  weights: Record<keyof typeof actorScoreLabels, number>; margin: number | null;
  candidates: (ActorProfile & { id: number; name: string; matchedCredit: string | null; breakdown: ActorScores })[];
};
export type ActorDetail = ActorRow & {
  normalizedName: string; scoreBreakdown: ActorScores; evidence: ActorEvidence | null;
  cachedProfile: ActorProfile | null; articleUrl: string | null;
};
export const actorReviewPath = "/v2/operations/actor-review" as const;
export const actorReviewEndpoint = "v2/operations/actor-review";
export const percent = new Intl.NumberFormat("en-IN", { style: "percent", maximumFractionDigits: 1 });

export function actorParams(search: ActorSearch) {
  const params = new URLSearchParams();
  if (search.status) params.set("status", search.status);
  if (search.q) params.set("q", search.q);
  if (search.minConfidence !== undefined) params.set("minConfidence", String(search.minConfidence));
  return params;
}
