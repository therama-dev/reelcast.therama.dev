import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { TileCard } from "@/components/NewsTileFeed";
import { Button } from "@/components/ui/button";
import type { Announcement } from "@/lib/movies.types";
import { announcementsInfiniteQuery, NEWS_DEFAULT_PER_PAGE } from "@/lib/queries";
import { cn } from "@/lib/utils";

export const ORIGINAL_KINDS = [
  { value: "all", label: "All" },
  { value: "ott", label: "OTT" },
  { value: "theatrical", label: "Theatres" },
  { value: "box_office", label: "Box office" },
] as const;
export type OriginalKind = (typeof ORIGINAL_KINDS)[number]["value"];
type OriginalsSearch = { kind?: Exclude<OriginalKind, "all"> };

export function validateOriginalsSearch(s: Record<string, unknown>): OriginalsSearch {
  const kind = s["kind"];
  return kind === "ott" || kind === "theatrical" || kind === "box_office" ? { kind } : {};
}

/** Which shelf an Original sits on: its editorial sections first, then the article's own tag. */
export function originalKindOf(article: Announcement): Exclude<OriginalKind, "all"> | null {
  const sections = article.editorial_sections ?? [];
  if (sections.includes("box_office") || article.ai.category === "box_office") return "box_office";
  if (sections.includes("ott") || article.ai.tag === "ott" || article.ai.isOtt) return "ott";
  if (sections.includes("theatrical") || article.ai.tag === "theatrical") return "theatrical";
  return null;
}

const query = () => announcementsInfiniteQuery(NEWS_DEFAULT_PER_PAGE, "originals");

export const Route = createFileRoute("/originals")({
  validateSearch: validateOriginalsSearch,
  loader: ({ context }) => context.queryClient.ensureInfiniteQueryData(query()),
  head: () => ({
    meta: [
      { title: "ReelCast Originals — OTT, theatre and box office roundups" },
      {
        name: "description",
        content:
          "Weekly OTT picks by language, theatre listings for your city and box office numbers, written by ReelCast.",
      },
      { property: "og:title", content: "ReelCast Originals" },
      {
        property: "og:description",
        content:
          "Weekly OTT picks by language, theatre listings for your city and box office numbers, written by ReelCast.",
      },
    ],
  }),
  component: OriginalsPage,
});

function OriginalsPage() {
  const { kind } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useSuspenseInfiniteQuery(query());
  const stories = useMemo(() => {
    const seen = new Set<string>();
    return data.pages.flatMap((p) => p.data).filter((a) => !seen.has(a.id) && seen.add(a.id));
  }, [data]);
  const shown = kind ? stories.filter((a) => originalKindOf(a) === kind) : stories;
  const error = data.pages.find((p) => p.error)?.error;
  const active: OriginalKind = kind ?? "all";

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <header className="mb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight">ReelCast Originals</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          What is new on streaming each week by language, what is playing in your city, and how the
          box office moved. Written by ReelCast from our release tracker.
        </p>
      </header>

      <div
        role="group"
        aria-label="Filter Originals"
        className="mb-5 flex gap-1.5 overflow-x-auto border-b pb-3"
      >
        {ORIGINAL_KINDS.map((k) => (
          <button
            key={k.value}
            type="button"
            aria-pressed={active === k.value}
            onClick={() =>
              void navigate({
                search: k.value === "all" ? {} : { kind: k.value },
                replace: true,
                resetScroll: false,
              })
            }
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
              active === k.value
                ? "bg-primary text-primary-foreground"
                : "bg-secondary/70 text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            {k.label}
          </button>
        ))}
      </div>

      {error && (
        <p className="mb-4 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
          {error}
        </p>
      )}
      {shown.length === 0 && !error ? (
        <p className="py-16 text-center text-muted-foreground">
          No Originals here yet. Check back soon.
        </p>
      ) : (
        <div
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          data-testid="originals-grid"
        >
          {shown.map((item) => (
            <TileCard key={item.id} item={item} />
          ))}
        </div>
      )}
      {hasNextPage && (
        <div className="flex justify-center pt-6">
          <Button
            type="button"
            variant="outline"
            className="rounded-full px-6"
            onClick={() => void fetchNextPage()}
            disabled={isFetchingNextPage}
          >
            {isFetchingNextPage ? "Loading more…" : "Load more Originals"}
          </Button>
        </div>
      )}
    </main>
  );
}
