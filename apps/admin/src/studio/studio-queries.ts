import { queryOptions } from "@tanstack/react-query";
import { api } from "../queries";
import type {
  StudioConfig,
  StudioDefaults,
  StudioMedia,
  StudioProject,
  StudioVideo,
  StudioRender,
} from "./studio-types";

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
export const studioVideosQuery = () =>
  queryOptions({
    queryKey: [...studioKey, "videos"],
    queryFn: ({ signal }) => api<{ data: StudioVideo[] }>(studioBase + "/videos", { signal }),
  });
export const studioProjectQuery = (id: string) =>
  queryOptions({
    queryKey: [...studioKey, "project", id],
    queryFn: ({ signal }) =>
      api<{ data: StudioProject }>(`${studioBase}/projects/${id}`, { signal }),
  });

export const studioMediaQuery = (id: string) =>
  queryOptions({
    queryKey: [...studioKey, "media", id],
    queryFn: ({ signal }) =>
      api<{ data: StudioMedia[] }>(`${studioBase}/projects/${id}/media`, { signal }),
  });
export const studioScriptQuery = (id: string) =>
  queryOptions({
    queryKey: [...studioKey, "script", id],
    queryFn: ({ signal }) =>
      api<{ data: StudioScript }>(`${studioBase}/projects/${id}/script`, { signal }),
    // While the voice is being made, check often so the admin sees it finish.
    refetchInterval: (query) => {
      const narration = query.state.data?.data.narration;
      return narration &&
        !narration.ready &&
        (narration.state === "queued" || narration.state === "running")
        ? 2500
        : false;
    },
  });
export const studioTagsQuery = (id: string) =>
  queryOptions({
    queryKey: [...studioKey, "tags", id],
    queryFn: ({ signal }) =>
      api<{ data: StudioTag[] }>(`${studioBase}/projects/${id}/tags`, { signal }),
  });
export const studioRendersQuery = (id: string) =>
  queryOptions({
    queryKey: [...studioKey, "renders", id],
    queryFn: ({ signal }) =>
      api<{ data: StudioRender[] }>(`${studioBase}/projects/${id}/renders`, { signal }),
    // Poll while anything is waiting or running; stop once everything has settled.
    refetchInterval: (query) =>
      query.state.data?.data.some((r) => r.status === "queued" || r.status === "running")
        ? 2000
        : false,
  });
export const renderVideoUrl = (projectId: string, renderId: string) =>
  `/api/${studioBase}/projects/${projectId}/renders/${renderId}/video`;
export const mediaUrl = (projectId: string, mediaId: string, file: "content" | "thumb") =>
  `/api/${studioBase}/projects/${projectId}/media/${mediaId}/${file}`;
export const assetUrl = (assetId: string) => `/api/${studioBase}/assets/${assetId}/content`;

/** Sends one raw file. The browser streams it; nothing is read into memory here. */
export function studioUpload<T>(csrf: string, path: string, file: File) {
  return api<T>(studioBase + path, {
    method: "POST",
    headers: { "x-csrf-token": csrf, "content-type": "application/octet-stream" },
    body: file,
  });
}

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
