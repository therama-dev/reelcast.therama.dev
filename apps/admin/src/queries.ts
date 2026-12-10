import { queryOptions } from "@tanstack/react-query";
import type { AnalyticsDays, AnalyticsResult, StatusResult } from "@/lib/status.types";

export const STATUS_REFRESH_MS = 30_000;

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, request?: RequestInit): Promise<T> {
  const response = await fetch("/api/" + path, request);
  const data = await response.json().catch(() => undefined);
  if (!response.ok) {
    if (response.status === 401 && path !== "login") window.dispatchEvent(new Event("admin-session-expired"));
    throw new ApiError(response.status, typeof data?.detail === "string" ? data.detail : data?.error ?? "Request failed");
  }
  return data as T;
}

export const statusQuery = () =>
  queryOptions({
    queryKey: ["admin", "status"],
    queryFn: () => api<StatusResult>("status"),
    refetchInterval: STATUS_REFRESH_MS,
  });

export const analyticsQuery = (days: AnalyticsDays = "30") =>
  queryOptions({
    queryKey: ["admin", "analytics", days],
    queryFn: () => api<AnalyticsResult>("analytics?days=" + encodeURIComponent(days)),
    refetchInterval: STATUS_REFRESH_MS,
  });
