import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import type { ReactNode } from "react";
import { NewsCard } from "@/components/NewsCard";
import { SocialLinks } from "@/components/SocialLinks";
import type { ArticleStatus } from "@/lib/movies.functions";
import {
  announcementsQuery,
  announcementTotalsQuery,
  NEWS_DEFAULT_PER_PAGE,
  NEWS_PER_PAGE,
} from "@/lib/queries";
import { cn } from "@/lib/utils";

type ArticleTab = "published" | "analysing";
type ArticlesSearch = { tab?: ArticleTab; page?: number; per?: number };

const TABS: { id: ArticleTab; label: string; status: ArticleStatus; hint: string }[] = [
  {
    id: "published",
    label: "Published",
    status: "done",
    hint: "Articles with an AI summary and the titles they mention.",
  },
  {
    id: "analysing",
    label: "Analysing",
    status: "pending",
    hint: "Fresh articles the AI hasn't summarised yet.",
  },
];

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): ArticlesSearch => {
    const page = Math.floor(Number(s["page"]));
    const per = Number(s["per"]);
    return {
      ...(s["tab"] === "analysing" ? { tab: "analysing" as const } : {}),
      ...(page > 1 ? { page } : {}),
      ...((NEWS_PER_PAGE as readonly number[]).includes(per) && per !== NEWS_DEFAULT_PER_PAGE
        ? { per }
        : {}),
    };
  },
  loaderDeps: ({ search }) => ({
    tab: search.tab ?? "published",
    page: search.page ?? 1,
    per: search.per ?? NEWS_DEFAULT_PER_PAGE,
  }),
  loader: ({ context, deps }) => {
    // The total only feeds the "Last" button and page count, so don't block the page on it.
    void context.queryClient.prefetchQuery(announcementTotalsQuery());
    return context.queryClient.ensureQueryData(
      announcementsQuery(statusOf(deps.tab), deps.page, deps.per),
    );
  },
  head: () => ({
    meta: [
      { title: "Reelcast — Indian OTT Releases, Theatrical Listings & Film News" },
      {
        name: "description",
        content:
          "Track city-wise Indian theatrical movies, OTT release calendars, ratings, and AI-summarized entertainment news.",
      },
      { property: "og:title", content: "Reelcast — Indian OTT Releases, Theatrical Listings & Film News" },
      {
        property: "og:description",
        content:
          "Track city-wise Indian theatrical movies, OTT release calendars, ratings, and AI-summarized entertainment news.",
      },
      { property: "og:image", content: "https://reelcast.therama.dev/fb_poster_v1.png" },
      { name: "twitter:image", content: "https://reelcast.therama.dev/fb_poster_v1.png" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ArticlesPage,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <p className="p-12 text-center text-muted-foreground">
      {error instanceof Error ? error.message : "Something went wrong."}
    </p>
  ),
});

function statusOf(tab: ArticleTab): ArticleStatus {
  return tab === "analysing" ? "pending" : "done";
}

function ArticlesPage() {
  const search = Route.useSearch();
  const tab = search.tab ?? "published";
  const page = search.page ?? 1;
  const per = search.per ?? NEWS_DEFAULT_PER_PAGE;
  const navigate = Route.useNavigate();
  const { data } = useSuspenseQuery(announcementsQuery(statusOf(tab), page, per));
  const totals = useQuery(announcementTotalsQuery()).data ?? null;
  const total = totals ? totals[statusOf(tab)] : null;
  const lastPage = total != null ? Math.max(1, Math.ceil(total / per)) : null;
  const hasNext = lastPage != null ? page < lastPage : data.data.length === per;
  const first = (page - 1) * per + 1;

  return (
    <main className="mx-auto max-w-7xl px-4 py-10">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
        <section aria-label="Articles" className="mx-auto w-full max-w-3xl">
          <p className="mb-2 text-sm font-semibold uppercase tracking-[0.25em] text-accent">
            From the press
          </p>
          <div>
            <h1 className="font-display text-4xl font-bold sm:text-5xl">Articles</h1>
            <p className="mt-2 text-muted-foreground">
              Film and streaming headlines from entertainment news sources.
            </p>
          </div>

      <div role="tablist" aria-label="Articles" className="mt-6 flex gap-1 border-b">
        {TABS.map((t) => {
          const active = t.id === tab;
          const count = totals?.[t.status];
          return (
            <Link
              key={t.id}
              to="/"
              search={(prev: ArticlesSearch) => ({
                ...(prev.per ? { per: prev.per } : {}),
                ...(t.id === "published" ? {} : { tab: t.id }),
              })}
              role="tab"
              aria-selected={active}
              className={cn(
                "-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
              {count != null && (
                <span className="rounded-full bg-secondary px-2 py-0.5 text-xs tabular-nums">
                  {count.toLocaleString("en-IN")}
                </span>
              )}
            </Link>
          );
        })}
      </div>
      <p className="mt-3 text-sm text-muted-foreground">{TABS.find((t) => t.id === tab)?.hint}</p>

      <div className="mt-4 mb-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <p>
          {data.data.length > 0 && (
            <>
              Showing {first}–{first + data.data.length - 1}
              {total != null && <> of {total.toLocaleString("en-IN")}</>}
            </>
          )}
        </p>
        <label className="flex items-center gap-2">
          Articles per page
          <select
            value={per}
            onChange={(e) =>
              navigate({
                search: {
                  ...(tab === "published" ? {} : { tab }),
                  per: Number(e.target.value),
                },
              })
            }
            className="rounded-md border bg-card px-2 py-1 text-foreground"
          >
            {NEWS_PER_PAGE.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>

      {data.error && (
        <p className="mb-6 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
          {data.error}
        </p>
      )}

      <div className="space-y-3">
        {data.data.map((a) => (
          <NewsCard key={a.id} item={a} />
        ))}
      </div>
      {data.data.length === 0 && !data.error && (
        <p className="py-16 text-center text-muted-foreground">No articles on this page.</p>
      )}

      <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-1.5">
        <PageLink page={1} disabled={page <= 1} label="First page">
          <ChevronsLeft className="size-4" /> First
        </PageLink>
        <PageLink page={page - 1} disabled={page <= 1} label="Previous page">
          <ChevronLeft className="size-4" /> Previous
        </PageLink>
        <span className="px-3 text-sm text-muted-foreground" aria-current="page">
          Page {page}
          {lastPage != null && <> of {lastPage}</>}
        </span>
        <PageLink page={page + 1} disabled={!hasNext} label="Next page">
          Next <ChevronRight className="size-4" />
        </PageLink>
        <PageLink
          page={lastPage ?? page}
          disabled={lastPage == null || page >= lastPage}
          label="Last page"
        >
          Last <ChevronsRight className="size-4" />
        </PageLink>
      </nav>
        </section>

        <aside className="hidden lg:block" aria-label="About">
          <div className="sticky top-20 space-y-6">
            <div className="rounded-lg border p-4 text-sm text-muted-foreground">
              <h2 className="mb-2 font-semibold text-foreground">About</h2>
              Indian film &amp; OTT news from entertainment publications, with AI summaries and a link to every
              original story.{" "}
              <Link to="/about" className="font-medium text-primary hover:underline">
                Learn more
              </Link>
              <div className="mt-3">
                <SocialLinks />
              </div>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}

function PageLink({
  page,
  disabled,
  label,
  children,
}: {
  page: number;
  disabled: boolean;
  label: string;
  children: ReactNode;
}) {
  const cls =
    "inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-sm font-medium transition-colors";
  if (disabled) {
    return (
      <span
        aria-disabled="true"
        aria-label={label}
        className={cn(cls, "cursor-not-allowed opacity-40")}
      >
        {children}
      </span>
    );
  }
  return (
    <Link
      to="/"
      search={(prev: ArticlesSearch) => ({
        ...(prev.tab ? { tab: prev.tab } : {}),
        ...(prev.per ? { per: prev.per } : {}),
        ...(page > 1 ? { page } : {}),
      })}
      aria-label={label}
      className={cn(cls, "bg-card hover:bg-muted")}
      onClick={() => window.scrollTo({ top: 0 })}
    >
      {children}
    </Link>
  );
}
