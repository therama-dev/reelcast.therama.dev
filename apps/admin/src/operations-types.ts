import type { Delivery } from "./delivery-queries";
import { matches, parseReportSearch } from "./report-period";
import { socialOutcomes, socialPlatforms, type SocialOutcome, type SocialPlatform } from "./social-types";

export const jobLabels = { theatrical: "Theatrical ingest", ott: "OTT harvest" } as const;
export const runJobs = ["theatrical", "ott"] as const;
export const runStatusLabels = { running: "Running", success: "Succeeded", partial: "Partial", failed: "Failed" } as const;
export const runStatuses = ["running", "success", "partial", "failed"] as const;
export type RunJob = typeof runJobs[number];
export type RunStatus = typeof runStatuses[number];
type Dates = { from?: string; to?: string };
export type OperationsSearch = Dates & {
  view?: "deliveries";
  job?: RunJob;
  platform?: SocialPlatform;
  status?: RunStatus | SocialOutcome;
};

export function parseOperationsSearch(search: Record<string, unknown>): OperationsSearch {
  const { from, to } = parseReportSearch(search);
  const dates = from && to ? { from, to } : {};
  if (search["view"] === "deliveries") {
    const platform = socialPlatforms.find((value) => value === search["platform"]);
    const status = socialOutcomes.find((value) => value === search["status"]);
    return { ...dates, view: "deliveries", ...(platform && { platform }), ...(status && { status }) };
  }
  const job = runJobs.find((value) => value === search["job"]);
  const status = runStatuses.find((value) => value === search["status"]);
  return { ...dates, ...(job && { job }), ...(status && { status }) };
}

export function parseOperationsOrigin(search: Record<string, unknown>) {
  const { view: _view, ...filters } = parseOperationsSearch(search);
  if (search["origin"] === "operations") {
    return { ...parseOperationsSearch({ ...search, view: "deliveries" }), origin: "operations" as const };
  }
  const runJob = runJobs.find((value) => value === search["runJob"]);
  if (search["origin"] === "run" && runJob && matches(/^[1-9]\d{0,18}$/, search["runId"])) {
    return { ...filters, origin: "run" as const, runJob, runId: search["runId"] };
  }
  return undefined;
}

export type RunRow = {
  id: string; job: RunJob; trigger: string; status: RunStatus;
  startedAt: string; finishedAt: string | null; durationSec: number | null;
};
export type RunDetail = RunRow & {
  from: string | null; to: string | null; error: string | null; metrics: Record<string, number> | null;
  evidence: { label: string; status?: RunStatus; counts: Record<string, number>; error: string | null }[];
  deliveries: Delivery[]; roundupUrl: string | null;
};
export const operationsDeliveryKey = ["admin", "operations-deliveries"] as const;
export const operationsRunKey = ["admin", "operations-run"] as const;

const timestamp = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short",
});
export function historyTime(value: string) { return timestamp.format(new Date(value)); }

export function durationLabel(seconds: number | null) {
  if (seconds === null) return "—";
  if (seconds < 60) return seconds + "s";
  return Math.floor(seconds / 60) + "m " + (seconds % 60) + "s";
}

export function evidenceLabel(label: string) {
  if (label === "tmdb") return "Title matching";
  if (label === "upcoming") return "Upcoming release updates";
  return label.replace(".now_showing", " · Now showing").replace(".coming_soon", " · Coming soon");
}
