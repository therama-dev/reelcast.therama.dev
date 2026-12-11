export type ReportSearch = { from?: string; to?: string; compare?: "off" };
export type ReportPeriod = { from: string; to: string; start: string; end: string };

export const matches = (pattern: RegExp, value: unknown): value is string =>
  typeof value === "string" && pattern.test(value);

export function parseReportSearch(search: Record<string, unknown>): ReportSearch {
  const from = search["from"];
  const to = search["to"];
  const date = /^\d{4}-\d{2}-\d{2}$/;
  return {
    ...(matches(date, from) && matches(date, to) && { from, to }),
    ...(search["compare"] === "off" && { compare: "off" as const }),
  };
}

const dateFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", dateStyle: "short" });
export const todayInIndia = () => dateFormat.format(new Date());

export function completeDays(days: number) {
  const today = Date.parse(todayInIndia() + "T00:00:00Z");
  const date = (offset: number) => new Date(today - offset * 86_400_000).toISOString().slice(0, 10);
  return { from: date(days), to: date(1) };
}

const longDay = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", dateStyle: "medium" });
export function formatReportRange(from: string, to: string) {
  return from === to ? longDay.format(new Date(from)) : longDay.format(new Date(from)) + " – " + longDay.format(new Date(to));
}
