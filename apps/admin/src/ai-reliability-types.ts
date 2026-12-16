import { matches, parseReportSearch } from "./report-period";

export const providerLabels = { ollama: "Ollama", gemini: "Gemini", claude: "Claude", deepseek: "DeepSeek" } as const;
export const pipelineLabels = {
  original_article: "Originals writer", quality_investigation: "Quality investigations", video_narration: "Video narration", social_metadata: "Social metadata", article_import: "Article import",
  announcement: "Announcements", ott_release: "OTT releases", tmdb_disambiguation: "Title matching",
} as const;
export const phaseLabels = { request_error: "Request error", task_failure: "Task failure" } as const;
export const categoryLabels = {
  rate_limit: "Rate limit or quota", access: "Authorization or access", timeout: "Timeout",
  network: "Network error", upstream: "Upstream error", invalid_response: "Unusable model response",
  rejected: "Request rejected", other: "Unclassified error",
} as const;

type Provider = keyof typeof providerLabels;
type Pipeline = keyof typeof pipelineLabels;
type Phase = keyof typeof phaseLabels;
export type ReliabilitySearch = { from?: string; to?: string; provider?: Provider; pipeline?: Pipeline };
export type IssueSearch = ReliabilitySearch & { phase?: Phase };

export function parseReliabilitySearch(search: Record<string, unknown>): ReliabilitySearch {
  const { from, to } = parseReportSearch(search);
  const provider = (Object.keys(providerLabels) as Provider[]).find((key) => key === search["provider"]);
  const pipeline = (Object.keys(pipelineLabels) as Pipeline[]).find((key) => key === search["pipeline"]);
  return { ...(from && to && { from, to }), ...(provider && { provider }), ...(pipeline && { pipeline }) };
}
export function parseIssueSearch(search: Record<string, unknown>): IssueSearch {
  const phase = search["phase"];
  return {
    ...parseReliabilitySearch(search),
    ...(matches(/^(request_error|task_failure)$/, phase) && { phase: phase as Phase }),
  };
}

export type AiMetric = { requests: number; retries: number; trackedRequests: number; errors: number; failures: number; tasks: number };
export type ReliabilityReport = {
  from: string; to: string; today: string; totals: AiMetric;
  daily: (AiMetric & { day: string })[];
  groups: (AiMetric & { provider: Provider; pipeline: Pipeline })[];
  quotas: { pipeline: Pipeline; unit: string; used: number; limit: number; configured: boolean; resetAt: string }[];
};
export type AiIssue = {
  id: string; happenedAt: string; day: string; provider: Provider; pipeline: Pipeline; phase: Phase;
  category: keyof typeof categoryLabels; httpStatus: number | null; requestNumber: number | null;
  runId: string | null; recordId: string | null; articleUrl: string | null; sourceKey: string | null;
};
export const reliabilityPath = "/v2/operations/ai-reliability" as const;
export const issuePath = "/v2/operations/ai-reliability/issues" as const;
export const reliabilityEndpoint = "v2/operations/ai-reliability";

export function aiSearchParams(search: IssueSearch) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) if (value) params.set(key, value);
  return params;
}
