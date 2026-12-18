import { useTransient } from "./use-transient";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAdminSession } from "../AdminSession";
import {
  studioKey,
  studioMediaQuery,
  studioProjectQuery,
  studioScriptQuery,
  studioWrite,
} from "./studio-queries";
import type { StudioInput, StudioScriptSegment } from "./studio-types";

const limit = 425;
const words = (segments: StudioScriptSegment[]) =>
  segments.reduce((total, s) => total + s.text.trim().split(/\s+/).filter(Boolean).length, 0);

export function StudioScriptPanel({
  projectId,
  revision,
  input,
  locked,
}: {
  projectId: string;
  revision: number;
  input: StudioInput;
  locked: boolean;
}) {
  const { csrf } = useAdminSession();
  const cache = useQueryClient();
  const script = useQuery(studioScriptQuery(projectId));
  const state = script.data?.data;
  const [segments, setSegments] = useState<StudioScriptSegment[]>([]);
  const [error, setError] = useTransient();
  const [notice, setNotice] = useTransient();
  useEffect(() => {
    if (state) setSegments(state.script?.segments ?? []);
  }, [state?.revision, state?.script?.source]); // eslint-disable-line react-hooks/exhaustive-deps
  const refresh = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: studioScriptQuery(projectId).queryKey }),
      cache.invalidateQueries({ queryKey: studioProjectQuery(projectId).queryKey }),
    ]);
  };
  const fail = (e: unknown) =>
    setError(e instanceof Error ? e.message : "That did not work. Try again.");
  const current = state?.revision ?? revision;
  const draft = useMutation({
    mutationFn: () =>
      studioWrite(csrf, "POST", `/projects/${projectId}/script/draft`, { revision: current }),
    onMutate: () => {
      setError(undefined);
      setNotice(undefined);
    },
    onSuccess: async () => {
      setNotice(
        input.kind === "script"
          ? "Your words are in place."
          : "Draft ready. Read it and edit anything.",
      );
      await refresh();
    },
    onError: fail,
  });
  const save = useMutation({
    mutationFn: () =>
      studioWrite(csrf, "PUT", `/projects/${projectId}/script`, { revision: current, segments }),
    onMutate: () => {
      setError(undefined);
      setNotice(undefined);
    },
    onSuccess: async () => {
      setNotice("Script saved.");
      await refresh();
    },
    onError: fail,
  });
  const narrate = useMutation({
    mutationFn: () =>
      studioWrite<{ data: { cached: boolean } }>(csrf, "POST", `/projects/${projectId}/narration`, {
        requestId: crypto.randomUUID(),
      }),
    onMutate: () => {
      setError(undefined);
      setNotice(undefined);
    },
    onSuccess: async ({ data }) => {
      setNotice(
        data.cached
          ? "That voice is already made."
          : "Making the voice. This can take a few minutes.",
      );
      await refresh();
    },
    onError: fail,
  });
  const spread = useMutation({
    mutationFn: () => studioWrite(csrf, "POST", `/projects/${projectId}/media/spread`),
    onMutate: () => {
      setError(undefined);
      setNotice(undefined);
    },
    onSuccess: async () => {
      setNotice("Pictures are now timed to the narration.");
      await cache.invalidateQueries({ queryKey: studioMediaQuery(projectId).queryKey });
    },
    onError: fail,
  });
  const busy = locked || draft.isPending || save.isPending || narrate.isPending || spread.isPending;
  const saved = state?.script;
  const edited = JSON.stringify(segments) !== JSON.stringify(saved?.segments ?? []);
  const count = words(segments);
  const change = (index: number, patch: Partial<StudioScriptSegment>) =>
    setSegments((all) => all.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  const voice = state?.narration;

  return (
    <section className="grid gap-3" aria-labelledby="studio-script-heading">
      <h2 id="studio-script-heading" className="text-lg font-semibold">
        Script and voice
      </h2>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy || edited} onClick={() => draft.mutate()}>
          {input.kind === "script"
            ? "Use my words"
            : saved
              ? "Draft again with Claude"
              : "Draft with Claude"}
        </Button>
        <Button
          disabled={busy || !edited || count === 0 || count > limit}
          onClick={() => save.mutate()}
        >
          {save.isPending ? "Saving…" : "Save script"}
        </Button>
      </div>
      {input.kind !== "script" && (
        <p className="text-xs text-muted-foreground">
          Claude writes a first draft from the article or text. Nothing is spoken until you make the
          voice.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      )}
      {segments.length > 0 && (
        <>
          <p className={`text-sm ${count > limit ? "text-destructive" : "text-muted-foreground"}`}>
            {count} of {limit} words · about {Math.round(count / 2.6)} s spoken
            {saved?.source === "claude" && state?.model ? ` · drafted by ${state.model}` : ""}
            {saved?.source === "verbatim" ? " · your words, not rewritten" : ""}
          </p>
          <ol className="grid gap-2">
            {segments.map((segment, index) => (
              <li key={index} className="grid gap-1 rounded-md border p-2">
                <label className="grid gap-1 text-sm">
                  <span className="text-xs text-muted-foreground">Part {index + 1}</span>
                  <textarea
                    className="min-h-16 rounded-md border bg-background px-3 py-2"
                    maxLength={650}
                    value={segment.text}
                    disabled={busy}
                    onChange={(e) =>
                      change(index, {
                        text: e.currentTarget.value,
                        emphasis: segment.emphasis.filter((p) => e.currentTarget.value.includes(p)),
                      })
                    }
                  />
                </label>
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="flex items-center gap-1">
                    Pace
                    <select
                      className="rounded-md border bg-background px-2 py-1"
                      value={segment.pace}
                      disabled={busy}
                      onChange={(e) =>
                        change(index, {
                          pace: e.currentTarget.value as StudioScriptSegment["pace"],
                        })
                      }
                    >
                      <option value="slow">Slow</option>
                      <option value="normal">Normal</option>
                      <option value="brisk">Brisk</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-1">
                    Pause after
                    <select
                      className="rounded-md border bg-background px-2 py-1"
                      value={segment.pause_after}
                      disabled={busy}
                      onChange={(e) =>
                        change(index, {
                          pause_after: e.currentTarget.value as StudioScriptSegment["pause_after"],
                        })
                      }
                    >
                      <option value="none">None</option>
                      <option value="short">Short</option>
                      <option value="medium">Medium</option>
                    </select>
                  </label>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy || segments.length === 1}
                    onClick={() => setSegments((all) => all.filter((_, i) => i !== index))}
                  >
                    Remove part
                  </Button>
                </div>
              </li>
            ))}
          </ol>
          <div>
            <Button
              size="sm"
              variant="outline"
              disabled={busy || segments.length >= 36}
              onClick={() =>
                setSegments((all) => [
                  ...all,
                  { text: "", pause_after: "short", pace: "normal", emphasis: [] },
                ])
              }
            >
              Add a part
            </Button>
          </div>
        </>
      )}
      {saved && saved.styleWarnings.length > 0 && (
        <div className="rounded-md border border-amber-500/50 p-2 text-sm">
          <p className="font-medium">House style notes (advice only, nothing is blocked)</p>
          <ul className="list-disc pl-5">
            {saved.styleWarnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      {saved && !edited && (
        <div className="grid gap-2 rounded-md border p-2 text-sm">
          <p>
            {voice?.ready
              ? `Voice ready (${(voice.durationSec ?? 0).toFixed(1)} s). Captions follow each word.`
              : voice?.state === "queued" || voice?.state === "running"
                ? "Making the voice…"
                : voice?.state === "failed"
                  ? "The last attempt to make the voice failed. Try again."
                  : "The voice has not been made for these words yet."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={
                busy ||
                voice?.ready ||
                voice?.state === "queued" ||
                voice?.state === "running" ||
                saved.tooLong
              }
              onClick={() => narrate.mutate()}
            >
              Make the voice
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => spread.mutate()}>
              Spread pictures across the narration
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Changing the words, the voice or the speed means making the voice again. The same words
            are never voiced twice.
          </p>
        </div>
      )}
    </section>
  );
}
