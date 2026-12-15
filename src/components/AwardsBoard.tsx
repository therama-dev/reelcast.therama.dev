import { useState } from "react";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { RefreshCw, Trophy, X } from "lucide-react";
import { NewsCard } from "@/components/NewsCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Announcement, AwardCategory, AwardEvent, AwardNominee } from "@/lib/movies.types";
import { cn } from "@/lib/utils";

export type AwardsSearch = { group?: AwardCategory["group"]; category?: string; title?: string };

const GROUPS = { film: "Film", tv: "Television", podcast: "Podcasts" } as const;

/** Calendar date in India, so the countdown matches on the server and in the browser. */
export const indiaToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

const day = (date: string) => format(parseISO(date), "d MMM");

export function seasonStats(event: AwardEvent, today: string) {
  const stat = (date: string, ahead: string, today_: string, past: string) => {
    const left = differenceInCalendarDays(parseISO(date), parseISO(today));
    if (left > 0)
      return { value: String(left), label: `${left === 1 ? "day" : "days"} to ${ahead}` };
    return left === 0 ? { value: "Today", label: today_ } : { value: day(date), label: past };
  };
  return [
    stat(event.nominationsDate, "nominations", "nominations", "nominations out"),
    stat(event.ceremonyDate, "the ceremony", "ceremony", "ceremony held"),
  ];
}

export function mostNominated(categories: AwardCategory[], limit = 5) {
  const counts = new Map<string, number>();
  for (const category of categories) {
    for (const nominee of category.nominees) {
      const work = nominee.work ?? nominee.name;
      counts.set(work, (counts.get(work) ?? 0) + 1);
    }
  }
  return [...counts]
    .filter(([, count]) => count > 1)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([work, count]) => ({ work, count }));
}

const pill = (active: boolean) =>
  cn(
    "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
    active
      ? "bg-primary text-primary-foreground"
      : "bg-secondary/70 text-muted-foreground hover:bg-secondary hover:text-foreground",
  );

function NomineeButton({
  nominee,
  active,
  onSelect,
}: {
  nominee: AwardNominee;
  active: boolean;
  onSelect: () => void;
}) {
  const secondary = [nominee.work !== nominee.name && nominee.work, nominee.detail].filter(Boolean);
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={cn(
        "flex h-full w-full items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-left transition-colors hover:bg-muted/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active && "border-primary bg-muted/60",
      )}
    >
      <span className="min-w-0">
        <span className="block text-sm font-semibold leading-snug">{nominee.name}</span>
        {secondary.length > 0 && (
          <span className="block text-xs text-muted-foreground">{secondary.join(" · ")}</span>
        )}
      </span>
      {nominee.winner && (
        <Badge className="shrink-0 gap-1">
          <Trophy className="size-3" aria-hidden="true" /> Winner
        </Badge>
      )}
    </button>
  );
}

function Nominations({
  event,
  search,
  today,
  onSearch,
}: {
  event: AwardEvent;
  search: AwardsSearch;
  today: string;
  onSearch: (next: AwardsSearch) => void;
}) {
  const groups = [...new Set(event.categories.map((c) => c.group))];
  const inGroup = event.categories.filter((c) => !search.group || c.group === search.group);
  const selected = inGroup.find((c) => c.name === search.category);
  const shown = selected ? [selected] : inGroup;
  const leaders = event.stage === "shortlists" || selected ? [] : mostNominated(inGroup);
  const toggleTitle = (title: string) => {
    const { title: current, ...rest } = search;
    onSearch(current === title ? rest : { ...rest, title });
  };

  return (
    <>
      <div className="space-y-2 border-b p-3">
        {groups.length > 1 && (
          <div role="group" aria-label="Nomination groups" className="flex gap-1.5 overflow-x-auto">
            {[undefined, ...groups].map((group) => (
              <button
                key={group ?? "all"}
                type="button"
                aria-pressed={search.group === group}
                onClick={() =>
                  onSearch({
                    ...(group ? { group } : {}),
                    ...(search.title ? { title: search.title } : {}),
                  })
                }
                className={pill(search.group === group)}
              >
                {group ? GROUPS[group] : "All"}
              </button>
            ))}
          </div>
        )}
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Category
          <select
            value={selected?.name ?? ""}
            onChange={(e) => {
              const { category: _previous, ...rest } = search;
              onSearch(e.target.value ? { ...rest, category: e.target.value } : rest);
            }}
            className="min-w-0 flex-1 rounded-md border bg-card px-2 py-1 text-foreground"
          >
            <option value="">All categories</option>
            {inGroup.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="p-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        {event.stage === "shortlists" && (
          <p className="mb-4 rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
            {event.nominationsDate > today
              ? `Nominations are announced on ${format(parseISO(event.nominationsDate), "EEEE, d MMMM yyyy")}. Until then, here are the shortlists from ${day(event.stageDate)}.`
              : `Nominations were announced on ${day(event.nominationsDate)} and are being added. These are the shortlists.`}
          </p>
        )}
        {leaders.length > 0 && (
          <ul aria-label="Most nominated" className="mb-4 flex flex-wrap gap-2">
            {leaders.map(({ work, count }) => (
              <li key={work}>
                <button
                  type="button"
                  onClick={() => toggleTitle(work)}
                  className={pill(search.title === work)}
                >
                  <strong className="text-sm">{count}</strong> {work}
                </button>
              </li>
            ))}
          </ul>
        )}
        {shown.map((category) => (
          <section key={category.name} aria-label={category.name} className="mb-5">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              {category.name}
            </h3>
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {category.nominees.map((nominee) => {
                const title = nominee.work ?? nominee.name;
                return (
                  <li key={`${nominee.name}-${title}`}>
                    <NomineeButton
                      nominee={nominee}
                      active={search.title === title}
                      onSelect={() => toggleTitle(title)}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <p className="text-xs text-muted-foreground">
          Source:{" "}
          <a
            href={event.source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            {event.source.name}
          </a>
        </p>
      </div>
    </>
  );
}

export function AwardsBoard({
  name,
  event,
  eventError,
  search,
  onSearch,
  articles,
  articlesError,
  isLoading,
  isRefreshing,
  onRefresh,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  today = indiaToday(),
}: {
  name: string;
  event: AwardEvent | null;
  eventError?: string | undefined;
  search: AwardsSearch;
  onSearch: (next: AwardsSearch) => void;
  articles: Announcement[];
  articlesError?: string | undefined;
  isLoading: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
  today?: string;
}) {
  const [tab, setTab] = useState<"nominations" | "articles">("nominations");
  const leftTitle = event?.stage === "shortlists" ? "Shortlists" : "Nominations";
  const column = (id: typeof tab) =>
    cn(
      "min-w-0 flex-col overflow-hidden rounded-xl border lg:flex lg:h-[calc(100vh-9rem)] lg:min-h-[32rem]",
      tab === id ? "flex" : "hidden",
    );

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b pb-4">
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.25em] text-accent">
            Awards season
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{name}</h1>
          {event && (
            <p className="mt-1 text-sm text-muted-foreground">
              {event.edition} · {format(parseISO(event.ceremonyDate), "EEEE, d MMMM yyyy")}
            </p>
          )}
        </div>
        {event && (
          <dl className="flex gap-2">
            {seasonStats(event, today).map(({ value, label }) => (
              <div
                key={label}
                className="flex flex-col-reverse rounded-lg border bg-card px-4 py-2 text-center"
              >
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="font-display text-2xl font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <div role="group" aria-label="Show" className="mb-3 flex gap-1.5 lg:hidden">
        {(["nominations", "articles"] as const).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={cn(pill(tab === id), "flex-1 justify-center")}
          >
            {id === "nominations" ? leftTitle : "Articles"}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-label={leftTitle} className={column("nominations")}>
          <h2 className="border-b px-3 py-3 text-sm font-bold">{leftTitle}</h2>
          {event ? (
            <Nominations event={event} search={search} today={today} onSearch={onSearch} />
          ) : (
            <p className="p-6 text-sm text-muted-foreground">
              {eventError ?? "Nominations are not available yet."}
            </p>
          )}
        </section>

        <section aria-label="Articles" className={column("articles")}>
          <div className="flex items-center justify-between gap-3 border-b px-3 py-1.5">
            <h2 className="text-sm font-bold">Articles</h2>
            <Button
              type="button"
              size="sm"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="rounded-full bg-blue-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              <RefreshCw className={cn("size-3.5", isRefreshing && "motion-safe:animate-spin")} />
              {isRefreshing ? "Refreshing…" : "Refresh stories"}
            </Button>
          </div>
          <div className="space-y-3 p-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            {search.title && (
              <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted px-3 py-1 text-sm">
                <span>Stories naming “{search.title}”</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const { title: _cleared, ...rest } = search;
                    onSearch(rest);
                  }}
                >
                  <X className="size-3.5" /> Clear
                </Button>
              </div>
            )}
            {articlesError && (
              <p className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
                {articlesError}
              </p>
            )}
            {articles.map((item) => (
              <NewsCard key={item.id} item={item} />
            ))}
            {articles.length === 0 && !articlesError && (
              <p className="py-16 text-center text-sm text-muted-foreground">
                {isLoading
                  ? "Loading stories…"
                  : search.title
                    ? "No stories name this title yet."
                    : "No stories yet."}
              </p>
            )}
            {hasNextPage && (
              <div className="flex justify-center">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onLoadMore}
                  disabled={isFetchingNextPage}
                  className="rounded-full px-6"
                >
                  {isFetchingNextPage ? "Loading more stories…" : "Load more stories"}
                </Button>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
