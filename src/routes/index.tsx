import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { useQuery, useSuspenseInfiniteQuery, useSuspenseQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  LayoutGrid,
  List,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { HomepageSections } from "@/components/HomepageSections";
import { homepageQuery } from "@/lib/homepage.functions";
import { NewsCard } from "@/components/NewsCard";
import { NewsTileFeed } from "@/components/NewsTileFeed";
import { SocialLinks } from "@/components/SocialLinks";
import { ARTICLE_TAGS, type ArticleStatus, type ArticleTag } from "@/lib/movies.functions";
import {
  announcementsInfiniteQuery,
  announcementsQuery,
  boxOfficeChartQuery,
  featuredSpotlightQuery,
  indiaBoxOfficeChartQuery,
  announcementTotalsQuery,
  NEWS_DEFAULT_PER_PAGE,
  NEWS_PER_PAGE,
} from "@/lib/queries";
import { cn } from "@/lib/utils";

type HomeView = "tile" | "list";
type ArticleTab = "published" | "analysing";
type ArticlesSearch = {
  view?: HomeView;
  tab?: ArticleTab;
  topic?: ArticleTag;
  page?: number;
  per?: number;
};

const VIEW_TABS: { id: HomeView; label: string; Icon: typeof LayoutGrid }[] = [
  { id: "tile", label: "Tile view", Icon: LayoutGrid },
  { id: "list", label: "List view", Icon: List },
];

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
    const requestedTopic = s["topic"];
    const rawTopic =
      requestedTopic === "trailer" || requestedTopic === "poster" ? "media" : requestedTopic;
    const topic =
      typeof rawTopic === "string" && (ARTICLE_TAGS as readonly string[]).includes(rawTopic)
        ? (rawTopic as ArticleTag)
        : undefined;
    return {
      ...(s["view"] === "list" ? { view: "list" as const } : {}),
      ...(s["tab"] === "analysing" ? { tab: "analysing" as const } : {}),
      ...(topic ? { topic } : {}),
      ...(page > 1 ? { page } : {}),
      ...((NEWS_PER_PAGE as readonly number[]).includes(per) && per !== NEWS_DEFAULT_PER_PAGE
        ? { per }
        : {}),
    };
  },
  loaderDeps: ({ search }) => ({
    view: search.view ?? "tile",
    tab: search.tab ?? "published",
    topic: search.topic,
    page: search.page ?? 1,
    per: search.per ?? NEWS_DEFAULT_PER_PAGE,
  }),
  loader: async ({ context, deps }) => {
    if (deps.view === "tile") {
      if (deps.topic === "box_office") {
        await Promise.all([
          context.queryClient.ensureQueryData(indiaBoxOfficeChartQuery(25)),
          context.queryClient.ensureQueryData(boxOfficeChartQuery("domestic", 10)),
        ]);
        return;
      }
      const homepage = deps.topic ? null : await context.queryClient
        .ensureQueryData({ ...homepageQuery(), revalidateIfStale: true }).catch(() => null);
      if (homepage && !homepage.sections.some((section) => !section.hidden && section.kind === "articles")) return;
      if (!homepage && (!deps.topic || deps.topic === "featured")) {
        void context.queryClient.prefetchQuery(featuredSpotlightQuery());
      }
      return context.queryClient.ensureInfiniteQueryData(
        announcementsInfiniteQuery(NEWS_DEFAULT_PER_PAGE, deps.topic),
      );
    }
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
      {
        property: "og:title",
        content: "Reelcast — Indian OTT Releases, Theatrical Listings & Film News",
      },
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
  const { view = "tile", topic } = Route.useSearch();
  return view === "tile" && !topic ? <ManagedHomepage /> : <LegacyArticlesPage view={view} topic={topic} />;
}

function ManagedHomepage() {
  const { data } = useQuery(homepageQuery());
  if (!data) return <LegacyArticlesPage view="tile" />;

  const spotlightIds = data.sections.find((section) => section.kind === "spotlight" && !section.hidden)
    ?.stories?.map(({ id }) => id) ?? [];
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="sr-only">ReelCast</h1>
      <HomepageSections content={data} renderArticles={({ title }) => (
        <>
          <ArticlesHeading view="tile" title={title} subheading />
          <TileViewSection embeddedSpotlight={false} excludeStoryIds={spotlightIds} />
        </>
      )} />
    </main>
  );
}

function LegacyArticlesPage({ view, topic }: { view: HomeView; topic?: ArticleTag }) {
  const isBoxOffice = view === "tile" && topic === "box_office";
  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <ArticlesHeading
        view={view}
        showViewTabs={!isBoxOffice}
        {...(isBoxOffice && {
          eyebrow: "Collections & charts",
          title: "Box Office",
          subtitle: "Daily Indian theatrical collections and global weekend box office charts.",
        })}
      />
      {isBoxOffice ? <BoxOfficeSection /> : view === "tile" ? <TileViewSection /> : <ListViewSection />}
    </main>
  );
}

function BoxOfficeSection() {
  const navigate = Route.useNavigate();
  return (
    <NewsTileFeed
      stories={[]}
      topic="box_office"
      onTopicChange={(nextTopic) => {
        void navigate({
          to: "/",
          search: nextTopic === "all" ? {} : { topic: nextTopic },
        });
      }}
      isRefetching={false}
      onRefresh={() => {}}
      refreshNote=""
      hasNextPage={false}
      isFetchingNextPage={false}
      onLoadMore={() => {}}
    />
  );
}

function ArticlesHeading({
  view,
  eyebrow = "From the press",
  title = "Articles",
  subtitle = "Film and streaming headlines from entertainment news sources.",
  subheading = false,
  showViewTabs = true,
}: {
  view: HomeView;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  subheading?: boolean;
  showViewTabs?: boolean;
}) {
  const Heading = subheading ? "h2" : "h1";
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b pb-4">
      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.25em] text-accent">
          {eyebrow}
        </p>
        <Heading className="font-display text-3xl font-bold sm:text-4xl">{title}</Heading>
        <p className="mt-1 text-sm text-muted-foreground">
          {subtitle}
        </p>
      </div>

      {showViewTabs && (
        <div
          role="tablist"
          aria-label="Article view"
          className="inline-flex rounded-lg border bg-card p-1"
        >
          {VIEW_TABS.map(({ id, label, Icon }) => {
            const active = view === id;
            return (
              <Link
                key={id}
                to="/"
                search={id === "tile" ? {} : { view: "list" }}
                role="tab"
                aria-selected={active}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-3.5" />
                {label}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TileViewSection({ embeddedSpotlight = true, excludeStoryIds }: {
  embeddedSpotlight?: boolean; excludeStoryIds?: readonly string[];
}) {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const topic = search.topic ?? "all";
  const { data, refetch, isRefetching, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useSuspenseInfiniteQuery(announcementsInfiniteQuery(NEWS_DEFAULT_PER_PAGE, search.topic));
  const showSpotlight = embeddedSpotlight && (topic === "all" || topic === "featured");
  const spotlight = useQuery({ ...featuredSpotlightQuery(), enabled: showSpotlight });
  const [refreshNote, setRefreshNote] = useState("");

  const stories = data.pages.flatMap((page) => page.data);
  const error = data.pages.find((page) => page.error)?.error;

  async function handleRefresh() {
    setRefreshNote("");
    const [result] = await Promise.all([
      refetch(),
      showSpotlight ? spotlight.refetch() : undefined,
    ]);
    setRefreshNote(
      result.data?.pages.some((p) => p.error)
        ? "Could not refresh live stories."
        : "You’re up to date",
    );
  }

  return (
    <NewsTileFeed
      stories={stories}
      {...((showSpotlight || !embeddedSpotlight) && { spotlight: spotlight.data?.data ?? [] })}
      {...(excludeStoryIds && { excludeStoryIds })}
      topic={topic}
      onTopicChange={(nextTopic) => {
        void navigate({
          to: "/",
          search: nextTopic === "all" ? {} : { topic: nextTopic },
        });
      }}
      isRefetching={isRefetching}
      onRefresh={handleRefresh}
      refreshNote={refreshNote}
      error={error}
      hasNextPage={Boolean(hasNextPage)}
      isFetchingNextPage={isFetchingNextPage}
      onLoadMore={() => void fetchNextPage()}
    />
  );
}

function ListViewSection() {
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
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
      <section aria-label="Articles" className="mx-auto w-full max-w-3xl">
        <div role="tablist" aria-label="Articles" className="flex gap-1 border-b">
          {TABS.map((t) => {
            const active = t.id === tab;
            const count = totals?.[t.status];
            return (
              <Link
                key={t.id}
                to="/"
                search={(prev: ArticlesSearch) => ({
                  view: "list" as const,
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
                    view: "list",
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
            Indian film &amp; OTT news from entertainment publications, with AI summaries and a link
            to every original story.{" "}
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
        view: "list" as const,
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
