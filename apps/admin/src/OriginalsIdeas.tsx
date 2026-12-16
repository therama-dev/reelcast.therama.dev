import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lightbulb } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "./queries";

type GenerateInput = { originalType: "ott_weekly"; language: string; from: string; to: string };
export type ComposeInput = { originalType: string; language: string | null; title: string };
export type Idea = {
  key: string;
  kind: "ott_weekly" | "buzz" | "release_changes" | "theatre_to_streaming";
  title: string;
  detail: string;
  score: number;
  covered: boolean;
  items: string[];
  action: { type: "generate"; input: GenerateInput } | ({ type: "compose" } & ComposeInput);
};

const KIND_LABELS: Record<Idea["kind"], string> = {
  ott_weekly: "Weekly guide",
  buzz: "In the news",
  release_changes: "Dates moved",
  theatre_to_streaming: "Theatres to streaming",
};

const path = "v2/editorial/originals/ideas";

/** Ranked ideas for the next Original, with one-click actions. */
export function OriginalsIdeas({
  csrf,
  disabled,
  onGenerate,
  onCompose,
}: {
  csrf: string;
  disabled: boolean;
  onGenerate: (input: GenerateInput) => void;
  onCompose: (input: ComposeInput) => void;
}) {
  const queryClient = useQueryClient();
  const ideas = useQuery({
    queryKey: ["admin", "originals", "ideas"],
    queryFn: () => api<{ data: Idea[]; hiddenCount: number }>(path),
  });
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  async function post(url: string, body: unknown) {
    setWorking(true);
    setError("");
    try {
      await api(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify(body),
      });
      await queryClient.invalidateQueries({ queryKey: ["admin", "originals", "ideas"] });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWorking(false);
    }
  }

  const list = ideas.data?.data ?? [];
  return (
    <section aria-label="Ideas" className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Lightbulb className="h-4 w-4 text-primary" aria-hidden />
          <h2 className="font-medium">Ideas</h2>
          <span className="text-xs text-muted-foreground">
            From releases, news and date changes. Already covered ideas sit at the bottom.
          </span>
        </div>
        {!!ideas.data?.hiddenCount && (
          <Button
            variant="ghost"
            size="sm"
            disabled={working}
            onClick={() => void post(`${path}/restore`, {})}
          >
            Show {ideas.data.hiddenCount} hidden
          </Button>
        )}
      </div>
      {ideas.isPending && <p className="text-sm text-muted-foreground">Looking for ideas…</p>}
      {ideas.isError && (
        <p role="alert" className="text-sm text-destructive">
          {ideas.error.message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {ideas.data && list.length === 0 && (
        <p className="text-sm text-muted-foreground">No ideas right now.</p>
      )}
      {list.length > 0 && (
        <ul className="grid gap-2 md:grid-cols-2">
          {list.slice(0, 8).map((idea) => (
            <li
              key={idea.key}
              aria-label={idea.title}
              className={"space-y-2 rounded-lg border p-3" + (idea.covered ? " opacity-60" : "")}
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="rounded bg-secondary px-1.5 py-0.5">{KIND_LABELS[idea.kind]}</span>
                {idea.covered && <span>Already covered</span>}
              </div>
              <p className="text-sm font-medium">{idea.title}</p>
              <p className="text-sm text-muted-foreground">{idea.detail}</p>
              <div className="flex flex-wrap gap-2">
                {idea.action.type === "generate" ? (
                  <Button
                    size="sm"
                    disabled={disabled || working}
                    onClick={() => {
                      if (idea.action.type === "generate") onGenerate(idea.action.input);
                    }}
                  >
                    Write draft
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    disabled={disabled || working}
                    onClick={() => {
                      if (idea.action.type === "compose") {
                        const { originalType, language, title } = idea.action;
                        onCompose({ originalType, language, title });
                      }
                    }}
                  >
                    Start draft
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={working}
                  onClick={() => void post(`${path}/hide`, { key: idea.key, days: 7 })}
                >
                  Snooze a week
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={working}
                  onClick={() => void post(`${path}/hide`, { key: idea.key, days: null })}
                >
                  Dismiss
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
