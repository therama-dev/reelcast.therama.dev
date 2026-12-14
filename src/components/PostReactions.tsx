import { useEffect, useId, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  ChevronDown,
  Flame,
  Lightbulb,
  LockKeyhole,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { chooseReaction, reactionQuery, toggleLike } from "@/lib/reaction-queries";
import { publicReactions, type Reaction, type ReactionSurface } from "@/lib/reactions";
import { cn } from "@/lib/utils";

const options = {
  like: { label: "Like", Icon: ThumbsUp, tone: "text-amber-700 dark:text-amber-300" },
  excited: { label: "Excited", Icon: Flame, tone: "text-rose-700 dark:text-rose-300" },
  useful: { label: "Useful", Icon: Lightbulb, tone: "text-emerald-700 dark:text-emerald-300" },
  wow: { label: "Wow", Icon: Sparkles, tone: "text-sky-700 dark:text-sky-300" },
  dislike: { label: "Dislike", Icon: ThumbsDown, tone: "text-foreground" },
};

const focus =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1";
const action = cn(
  "inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border bg-background px-2.5 text-xs font-semibold transition-colors hover:bg-muted sm:text-sm",
  focus,
);
const numeric = new Intl.NumberFormat();

export function PostReactions({
  articleId,
  surface = "card",
  className,
}: {
  articleId: string;
  surface?: ReactionSurface;
  className?: string;
}) {
  const id = articleId.toLowerCase();
  const target = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(surface === "article");
  const [picker, setPicker] = useState(false);
  const labelId = useId();
  const countLabelId = useId();
  const client = useQueryClient();
  const { data } = useQuery({
    ...reactionQuery(client, id),
    enabled: visible && typeof window !== "undefined",
  });

  useEffect(() => {
    if (visible) return;
    const node = target.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          observer.disconnect();
          setVisible(true);
        }
      },
      { rootMargin: "120px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  if (!data) return <span ref={target} className="block h-px w-px" aria-hidden="true" />;

  const { summary, retry } = data;
  const chosen = summary.myReaction;
  const { Icon, label, tone } = options[chosen ?? "like"];
  const select = (reaction: Reaction | null) => {
    chooseReaction(client, id, { reaction, surface });
    setPicker(false);
  };
  const preferredSide = surface === "article" ? "bottom" : "top";

  return (
    <div
      className={cn("relative z-10 flex min-w-0 flex-wrap items-center gap-x-1 gap-y-1", className)}
    >
      <button
        type="button"
        aria-pressed={chosen !== null}
        aria-label={
          chosen ? `Remove ${label}${chosen === "dislike" ? " (private)" : ""} reaction` : "Like"
        }
        title={chosen ? `Remove ${label}` : "Like"}
        className={cn(action, chosen && "border-primary/50 bg-primary/10")}
        onClick={() => toggleLike(client, id, surface)}
      >
        <Icon className={cn("size-4", chosen && tone)} aria-hidden="true" />
        {label}
        {chosen === "dislike" && <LockKeyhole className="size-3" aria-hidden="true" />}
      </button>

      <Popover open={picker} onOpenChange={setPicker}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Choose a reaction"
            title="Choose a reaction"
            className={cn(action, "w-11 px-0", picker && "border-primary/50 bg-primary/10")}
          >
            <ChevronDown className="size-4" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          side={preferredSide}
          sideOffset={8}
          collisionPadding={8}
          aria-labelledby={labelId}
          className="w-[min(23rem,calc(100vw-1rem))] rounded-xl p-3 motion-reduce:animate-none"
        >
          <div className="flex items-center justify-between">
            <h2 id={labelId} className="text-sm font-semibold">
              Choose a reaction
            </h2>
            <PopoverPrimitive.Close
              className={cn("grid size-11 place-items-center rounded-md hover:bg-muted", focus)}
              aria-label="Close reaction picker"
            >
              <X className="size-4" aria-hidden="true" />
            </PopoverPrimitive.Close>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {publicReactions.map((type) => {
              const option = options[type];
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={chosen === type}
                  className={cn(
                    "relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-lg bg-muted px-0.5 text-[11px] font-semibold hover:bg-primary/10 sm:text-xs",
                    chosen === type && "ring-1 ring-inset ring-primary",
                    focus,
                  )}
                  onClick={() => select(type)}
                >
                  <option.Icon className={cn("size-5", option.tone)} aria-hidden="true" />
                  {option.label}
                  {chosen === type && (
                    <Check className="absolute top-1 right-1 size-3" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
          <div className="mt-3 border-t pt-2">
            <button
              type="button"
              aria-pressed={chosen === "dislike"}
              className={cn(
                "flex min-h-11 w-full items-center gap-2 rounded-lg bg-muted px-2 text-left hover:bg-primary/10",
                chosen === "dislike" && "ring-1 ring-inset ring-primary",
                focus,
              )}
              onClick={() => select("dislike")}
            >
              <ThumbsDown className="size-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">
                <span className="block text-sm font-semibold">Dislike</span>
                <span className="block text-xs text-muted-foreground">
                  Only you can see your Dislike
                </span>
              </span>
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                {chosen === "dislike" ? (
                  <Check className="size-3" />
                ) : (
                  <LockKeyhole className="size-3" />
                )}
                Private
              </span>
            </button>
          </div>
          {chosen !== null && (
            <button
              type="button"
              onClick={() => select(null)}
              className={cn(
                "mt-2 min-h-11 w-full rounded-lg text-sm font-semibold hover:bg-muted",
                focus,
              )}
            >
              Remove reaction
            </button>
          )}
        </PopoverContent>
      </Popover>

      {summary.total > 0 && (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-muted-foreground tabular-nums hover:bg-muted",
                focus,
              )}
              aria-label={`View ${numeric.format(summary.total)} public reactions`}
              title="View public reactions"
            >
              <ThumbsUp className="size-3.5" aria-hidden="true" />
              {numeric.format(summary.total)}
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            side={preferredSide}
            collisionPadding={8}
            aria-labelledby={countLabelId}
            className="w-56 p-3 motion-reduce:animate-none"
          >
            <div className="flex items-center justify-between gap-1">
              <h2 id={countLabelId} className="text-sm font-semibold">
                {numeric.format(summary.total)} {summary.total === 1 ? "reaction" : "reactions"}
              </h2>
              <PopoverPrimitive.Close
                className={cn(
                  "grid size-11 shrink-0 place-items-center rounded-md hover:bg-muted",
                  focus,
                )}
                aria-label="Close reaction counts"
              >
                <X className="size-4" aria-hidden="true" />
              </PopoverPrimitive.Close>
            </div>
            <dl className="space-y-1" aria-labelledby={countLabelId}>
              {publicReactions.map((type) => {
                const option = options[type];
                return (
                  <div
                    key={type}
                    className="flex items-center justify-between gap-3 rounded-md bg-muted px-2 py-1.5 text-sm"
                  >
                    <dt className="inline-flex items-center gap-2">
                      <option.Icon className={cn("size-4", option.tone)} aria-hidden="true" />
                      {option.label}
                    </dt>
                    <dd className="font-semibold tabular-nums">
                      {numeric.format(summary.counts[type])}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </PopoverContent>
        </Popover>
      )}

      <span
        role="status"
        className={cn(
          "w-full text-xs text-muted-foreground",
          chosen !== "dislike" && !retry && "sr-only",
        )}
      >
        {retry
          ? "Reaction wasn’t saved."
          : chosen === "dislike"
            ? "Only you can see your Dislike."
            : chosen
              ? `${label} selected.`
              : "No reaction selected."}
      </span>
      {retry && (
        <button
          type="button"
          className={cn("min-h-11 rounded-lg px-2 text-xs font-semibold underline", focus)}
          onClick={() => chooseReaction(client, id, retry)}
        >
          Retry
        </button>
      )}
    </div>
  );
}
