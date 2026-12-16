export interface Run {
  id: string;
  attempt: number;
  workflow: string;
  branch: string;
  sha: string;
  actor: string;
  trigger: string;
  status: string;
  started: string;
  finished: string | null;
  problem: string | null;
  total: number;
  passed: number;
  failed: number;
  jobs: { name: string; status: string; step?: string }[];
  artifacts: { id: string; name: string; available: boolean }[] | null;
}
export interface Ticket {
  id: string;
  name: string;
  branch: string;
  suite: string;
  category: string;
  priority: string;
  state: string;
  owner_name: string;
  occurrences: number;
  streak: number;
  first_seen: string;
  last_seen: string;
  resolved: string | null;
  failures: { id: string; attempt: number; sha: string; evidence: string; finished: string }[];
  history: { actor: string; note: string; created: string }[];
}
export interface Coverage {
  file: string;
  lines: number[];
  functions: number[];
  branches: number[];
}
export interface Hub {
  repo: string;
  repositories: string[];
  states: string[];
  runs: Run[];
  tickets: Ticket[];
  trend: {
    day: string;
    passed: number;
    total: number;
    first: number;
    first_pass: number;
    duration: number;
    p95: number;
  }[];
  coverage: {
    name: string;
    started: string;
    run_id: string;
    attempt: number;
    coverage: Coverage[];
  }[];
  settings: Record<string, boolean>;
  sync: { synced: string | null; error: string | null; requested: boolean } | null;
  pushes: { sha: string; branch: string; actor: string; received: string; status: string | null }[];
  tests: {
    suite: string;
    name: string;
    total: number;
    failed: number;
    ms: number;
    slowest: number;
    flaky: boolean;
  }[];
}
export function percent(n: number, d: number) {
  return d ? ((100 * n) / d).toFixed(1) + "%" : "—";
}
export function coverage(files: Coverage[], kind: "lines" | "branches" | "functions") {
  return percent(
    files.reduce((sum, f) => sum + (f[kind][0] ?? 0), 0),
    files.reduce((sum, f) => sum + (f[kind][1] ?? 0), 0),
  );
}
export function summary(trend: Hub["trend"]) {
  const totals = trend.reduce(
    (s, d) => ({
      total: s.total + d.total,
      passed: s.passed + d.passed,
      first: s.first + d.first,
      first_pass: s.first_pass + d.first_pass,
    }),
    { total: 0, passed: 0, first: 0, first_pass: 0 },
  );
  return {
    success: percent(totals.passed, totals.total),
    first: percent(totals.first_pass, totals.first),
  };
}
