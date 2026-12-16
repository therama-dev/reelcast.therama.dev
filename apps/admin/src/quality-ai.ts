import type { Ticket } from "./quality";
export const hubPath = "/v2/system/quality";
export const aiPath = "v2/system/quality/ai";
export type Options = {
  enabled: boolean;
  automatic: boolean;
  test: boolean;
  build: boolean;
  coverage: boolean;
  flaky: boolean;
  history: boolean;
  notifications: boolean;
  model: string;
  dailyLimit: number;
  retries: number;
  retention: number;
  inputPrice: number | null;
  outputPrice: number | null;
};
export type Analysis = {
  summary: string;
  cause: string;
  reasoning: string;
  confidence: string;
  category: string;
  fix: string;
  reproduce: string;
  patch: string;
  files: { path: string; line: number }[];
};
export type Resolution = {
  ticket: string;
  cause: string;
  fix: string;
  commit_sha: string | null;
  author: string;
  updated: string;
  name: string;
  repo: string;
  state: string;
  occurrences: string;
  last_seen: string;
  related: string[];
  accurate: boolean | null;
};
export type Investigation = {
  id: string;
  ticket: string | null;
  run_id: string;
  attempt: number;
  repo: string;
  sha: string;
  branch: string;
  suite: string;
  kind: string;
  subject: string;
  state: string;
  created: string;
  started: string | null;
  finished: string | null;
  tries: number;
  reason: string | null;
  model: string | null;
  input_tokens: number;
  output_tokens: number;
  cost_usd: string | null;
  accurate: boolean | null;
  analysis: Analysis | null;
  evidence: {
    text: string;
    log: string;
    hint: string;
    command: string;
    files: { path: string; diff: string }[];
    similar: { id: string; name: string; cause: string; fix: string }[];
  } | null;
};
export type Metric = {
  repo: string;
  day: string;
  total: number;
  completed: number;
  failed: number;
  limited: number;
  correct: number;
  reviewed: number;
  inputs: number;
  outputs: number;
  cost: string | null;
  duration: number | null;
};
export type AiData = {
  options: Options;
  models: string[];
  configured: boolean;
  used: number;
  repositories: string[];
  items: Investigation[];
  metrics: Metric[];
  knowledge: Resolution[];
  ticket: (Ticket & { repo: string }) | null;
};
export function totals(rows: Metric[]) {
  const sum = (
    key:
      "total" | "completed" | "failed" | "limited" | "correct" | "reviewed" | "inputs" | "outputs",
  ) => rows.reduce((n, r) => n + r[key], 0);
  const cost =
    rows.length && rows.every((r) => r.cost != null)
      ? "$" + rows.reduce((n, r) => n + Number(r.cost), 0).toFixed(5)
      : "—";
  return {
    completed: sum("completed"),
    pending: sum("total") - sum("completed") - sum("failed"),
    failed: sum("failed"),
    limited: sum("limited"),
    cost,
    accuracy: sum("reviewed") ? Math.round((100 * sum("correct")) / sum("reviewed")) + "%" : "—",
    reviewed: sum("reviewed"),
    inputs: sum("inputs"),
    outputs: sum("outputs"),
  };
}
export const ticketLabel = (s: string) => "OTT-" + s.padStart(4, "0");
export const pending = (r: Investigation) => ["analyzing", "queued"].includes(r.state);
export const feedback = (r: { accurate: boolean | null }) =>
  r.accurate === null ? "Unrated" : r.accurate ? "Accurate" : "Inaccurate";
export function matchesInvestigation(i: Investigation, query: string) {
  return [
    i.repo,
    i.branch,
    i.subject,
    i.kind,
    i.sha,
    i.model,
    i.analysis?.summary,
    i.ticket && ticketLabel(i.ticket),
  ]
    .join(" ")
    .toLowerCase()
    .includes(query.trim().toLowerCase());
}
export function download(text: string, filename: string) {
  const a = document.createElement("a");
  const href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  a.href = href;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
