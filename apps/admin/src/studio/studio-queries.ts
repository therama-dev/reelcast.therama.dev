import { queryOptions } from "@tanstack/react-query";
import { api } from "../queries";
import type { StudioConfig, StudioDefaults, StudioProject } from "./studio-types";

export const studioBase = "v2/studio";
export const studioKey = ["admin", "studio"] as const;

export const studioConfigQuery = () =>
  queryOptions({
    queryKey: [...studioKey, "config"],
    queryFn: ({ signal }) => api<{ data: StudioConfig }>(studioBase + "/config", { signal }),
    staleTime: 300_000,
  });
export const studioDefaultsQuery = () =>
  queryOptions({
    queryKey: [...studioKey, "defaults"],
    queryFn: ({ signal }) => api<{ data: StudioDefaults }>(studioBase + "/defaults", { signal }),
  });
export const studioProjectsQuery = (q: string, before?: string) =>
  queryOptions({
    queryKey: [...studioKey, "projects", q, before],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (before) params.set("before", before);
      const query = params.toString();
      return api<{ data: StudioProject[]; page: { nextBefore: string | null } }>(
        studioBase + "/projects" + (query ? "?" + query : ""),
        { signal },
      );
    },
  });
export const studioProjectQuery = (id: string) =>
  queryOptions({
    queryKey: [...studioKey, "project", id],
    queryFn: ({ signal }) =>
      api<{ data: StudioProject }>(`${studioBase}/projects/${id}`, { signal }),
  });

export function studioWrite<T>(
  csrf: string,
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
) {
  return api<T>(studioBase + path, {
    method,
    headers: {
      "x-csrf-token": csrf,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
