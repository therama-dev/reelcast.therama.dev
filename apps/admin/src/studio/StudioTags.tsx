import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminSession } from "../AdminSession";
import { api } from "../queries";
import { studioBase, studioTagsQuery, studioWrite } from "./studio-queries";
import type { StudioTagCandidate } from "./studio-types";

export function StudioTagsPanel({ projectId, locked }: { projectId: string; locked: boolean }) {
  const { csrf } = useAdminSession();
  const cache = useQueryClient();
  const tags = useQuery(studioTagsQuery(projectId));
  const [q, setQ] = useState("");
  const [typed, setTyped] = useState("");
  const [found, setFound] = useState<StudioTagCandidate[]>();
  const [error, setError] = useState<string>();
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : "That did not work.");
  const done = (data: unknown) => cache.setQueryData(studioTagsQuery(projectId).queryKey, data);
  const search = useMutation({
    mutationFn: () =>
      api<{ data: StudioTagCandidate[] }>(
        `${studioBase}/tmdb/search?q=${encodeURIComponent(q.trim())}`,
      ),
    onMutate: () => setError(undefined),
    onSuccess: ({ data }) => setFound(data),
    onError: fail,
  });
  const add = useMutation({
    mutationFn: (tag: { kind: string; label: string; tmdbId?: number }) =>
      studioWrite(csrf, "POST", `/projects/${projectId}/tags`, tag),
    onMutate: () => setError(undefined),
    onSuccess: done,
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: (tag: { kind: string; label: string }) =>
      studioWrite(
        csrf,
        "DELETE",
        `/projects/${projectId}/tags?kind=${encodeURIComponent(tag.kind)}&label=${encodeURIComponent(tag.label)}`,
      ),
    onSuccess: done,
    onError: fail,
  });
  const busy = locked || add.isPending || remove.isPending;
  return (
    <section className="grid gap-3" aria-labelledby="studio-tags-heading">
      <h2 id="studio-tags-heading" className="text-lg font-semibold">
        Tags
      </h2>
      <p className="text-xs text-muted-foreground">
        TMDB only helps find the right title or person. Its pictures are never used here: upload the
        pictures yourself.
      </p>
      <ul className="flex flex-wrap gap-2">
        {(tags.data?.data ?? []).map((tag) => (
          <li
            key={tag.kind + tag.label}
            className="flex items-center gap-1 rounded-full border px-3 py-1 text-sm"
          >
            <span>{tag.label}</span>
            <span className="text-xs text-muted-foreground">
              {tag.kind}
              {tag.tmdbId ? ` · TMDB ${tag.tmdbId}` : ""}
            </span>
            <button
              type="button"
              aria-label={`Remove tag ${tag.label}`}
              className="px-1"
              disabled={busy}
              onClick={() => remove.mutate(tag)}
            >
              ×
            </button>
          </li>
        ))}
        {tags.data && tags.data.data.length === 0 && (
          <li className="text-sm text-muted-foreground">No tags yet.</li>
        )}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Input
          className="max-w-xs"
          placeholder="Search TMDB for a film, show or person"
          value={q}
          disabled={busy}
          onChange={(e) => setQ(e.currentTarget.value)}
        />
        <Button
          variant="outline"
          disabled={busy || q.trim().length < 2 || search.isPending}
          onClick={() => search.mutate()}
        >
          Search
        </Button>
      </div>
      {found && (
        <ul className="grid gap-1">
          {found.length === 0 && <li className="text-sm text-muted-foreground">Nothing found.</li>}
          {found.map((c) => (
            <li
              key={c.kind + c.tmdbId}
              className="flex items-center justify-between gap-2 rounded-md border p-2 text-sm"
            >
              <span>
                {c.label}
                {c.year ? ` (${c.year})` : ""}{" "}
                <span className="text-xs text-muted-foreground">
                  {c.kind}
                  {c.note ? ` · ${c.note}` : ""}
                </span>
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => add.mutate({ kind: c.kind, label: c.label, tmdbId: c.tmdbId })}
              >
                Add tag
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Input
          className="max-w-xs"
          placeholder="Or type your own tag"
          value={typed}
          maxLength={120}
          disabled={busy}
          onChange={(e) => setTyped(e.currentTarget.value)}
        />
        <Button
          variant="outline"
          disabled={busy || !typed.trim()}
          onClick={() => {
            add.mutate({ kind: "keyword", label: typed.trim() });
            setTyped("");
          }}
        >
          Add my tag
        </Button>
      </div>
    </section>
  );
}
