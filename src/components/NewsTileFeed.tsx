import { useEffect, useMemo, useState, type ReactNode } from "react";
import { format, formatDistanceToNowStrict, isValid, parseISO } from "date-fns";
import {
  ArrowDown,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Flame,
  MoreHorizontal,
  Radio,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { FeaturedBadge } from "@/components/FeaturedBadge";
import { ArticleImage } from "@/components/ArticleImage";
import { BoxOfficeWidget } from "@/components/BoxOfficeWidget";
import { IndiaBoxOfficeWidgets } from "@/components/IndiaBoxOfficeWidgets";
import { domainOf, SourceFavicon } from "@/components/NewsCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isFeaturedArticle, type Announcement } from "@/lib/movies.types";
import { cn } from "@/lib/utils";

export type TileTopic = "all" | "featured" | "media" | "box_office";

export const TILE_TOPICS: { value: TileTopic; label: string }[] = [
  { value: "all", label: "All stories" },
  { value: "featured", label: "Featured" },
  { value: "media", label: "Trailers, Teasers & Posters" },
  { value: "box_office", label: "Box Office" },
];

export function filterTileStories(stories: Announcement[], topic: TileTopic): Announcement[] {
  // Only published stories and eligible media appear in tile view.
  const analysed = stories.filter((s) => s.ai.status === "done");
  if (topic === "all") return analysed;
  if (topic === "featured") return analysed.filter(isFeaturedArticle);
  if (topic === "box_office") {
    return analysed.filter(
      (s) => s.editorial_sections?.includes("box_office") || s.ai.category === "box_office",
    );
  }
  return analysed.filter((s) =>
    s.media_kind === "trailer" || s.media_kind === "teaser" ||
    s.media_kind === "poster" || s.media_kind === "motion_poster",
  );
}

function relativeTime(value: string | null): string {
  if (!value) return "";
  const date = parseISO(value);
  if (!isValid(date)) return "";
  return formatDistanceToNowStrict(date, { addSuffix: true })
    .replace(" minutes", "m")
    .replace(" minute", "m")
    .replace(" hours", "h")
    .replace(" hour", "h")
    .replace(" days", "d")
    .replace(" day", "d");
}

function useCacheArticle() {
  const queryClient = useQueryClient();
  return (item: Announcement) => {
    queryClient.setQueryData(["announcement", item.id], { data: item });
  };
}

function StoryLink({
  item,
  children,
  className,
  "aria-label": label,
}: {
  item: Announcement;
  children: ReactNode;
  className: string;
  "aria-label"?: string;
}) {
  const cacheArticle = useCacheArticle();
  return (
    <Link
      to="/article/$id"
      params={{ id: item.id }}
      onClick={() => cacheArticle(item)}
      className={className}
      aria-label={label}
    >
      {children}
    </Link>
  );
}

function PublisherLine({ item, overlay = false }: { item: Announcement; overlay?: boolean }) {
  const source = item.publisher || item.source_name;
  const rel = relativeTime(item.published_at);
  const parsed = item.published_at ? parseISO(item.published_at) : null;
  const titleDate = parsed && isValid(parsed) ? format(parsed, "d MMM yyyy, h:mm a") : undefined;

  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-1.5 text-xs",
        overlay ? "text-white/85" : "text-muted-foreground",
      )}
    >
      <SourceFavicon domain={domainOf(item.source_url)} name={source} size={15} />
      <span className={cn("truncate font-medium", overlay ? "text-white" : "text-foreground/85")}>
        {source}
      </span>
      {rel && (
        <>
          <span aria-hidden="true">·</span>
          <time className="shrink-0" dateTime={item.published_at} title={titleDate}>
            {rel}
          </time>
        </>
      )}
    </div>
  );
}

export function selectFeaturedSpotlight(stories: Announcement[]): Announcement[] {
  const seen = new Set<string>();
  return stories.filter(isFeaturedArticle).filter((story) => {
    const title = story.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (seen.has(title)) return false;
    seen.add(title);
    return true;
  }).slice(0, 7);
}

const CAROUSEL_INTERVAL_MS = 4000;

export function FeaturedCarousel({ stories, preview = false }: { stories: Announcement[]; preview?: boolean }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const currentIndex = stories.length > 0 ? index % stories.length : 0;

  useEffect(() => {
    if (stories.length <= 1 || paused) return;
    const timer = window.setTimeout(() => {
      setIndex((i) => (i + 1) % stories.length);
    }, CAROUSEL_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [stories.length, currentIndex, paused]);

  if (stories.length === 0) return null;
  const story = stories[currentIndex]!;

  const frameClass = "absolute inset-0 block focus:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const hero = (
    <>
        <ArticleImage
          key={story.id}
          src={story.image_url}
          fallbackSrc={story.fallback_image_url}
          imageSource={story.image_source}
          sourceUrl={story.source_url}
          title={story.title}
          priority
          fit="contain"
          blurBackdrop
          className="h-full w-full rounded-none transition-transform duration-500 motion-safe:group-hover:scale-[1.02]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/15" />
        <div className="absolute left-4 top-4 flex items-center gap-2">
          {isFeaturedArticle(story) && <FeaturedBadge />}
          {(!isFeaturedArticle(story) || story.media_kind) && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-white backdrop-blur-xs">
              <Radio className="size-3 text-rose-400" />
              {story.media_kind ? story.media_kind.replace(/_/g, " ") : "Spotlight"}
            </span>
          )}
        </div>
        <div className="absolute inset-x-5 bottom-10">
          <PublisherLine item={story} overlay />
          <h2
            aria-live="polite"
            className="mt-2 line-clamp-3 max-w-xl text-xl font-bold leading-snug text-white sm:text-2xl"
          >
            {story.title}
          </h2>
          {story.media_kind && story.ai.summary && (
            <p className="mt-1 line-clamp-2 text-sm text-white/85">{story.ai.summary}</p>
          )}
        </div>
    </>
  );

  return (
    <section
      aria-label={stories.every(isFeaturedArticle) ? "Featured stories" : "News spotlight"}
      aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className="group overflow-hidden rounded-xl border bg-card sm:col-span-2"
    >
      <div className="relative min-h-[300px] overflow-hidden sm:min-h-[340px]">
        {preview ? <div className={frameClass}>{hero}</div>
          : <StoryLink item={story} className={frameClass} aria-label={story.title}>{hero}</StoryLink>}

        {stories.length > 1 && (
          <>
            <button
              type="button"
              title="Previous story"
              aria-label="Previous story"
              onClick={() => setIndex((i) => (i - 1 + stories.length) % stories.length)}
              className="absolute left-2 top-1/2 z-10 flex h-10 w-8 -translate-y-1/2 items-center justify-center rounded-md bg-black/55 text-white backdrop-blur-xs transition-colors hover:bg-black/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              title="Next story"
              aria-label="Next story"
              onClick={() => setIndex((i) => (i + 1) % stories.length)}
              className="absolute right-2 top-1/2 z-10 flex h-10 w-8 -translate-y-1/2 items-center justify-center rounded-md bg-black/55 text-white backdrop-blur-xs transition-colors hover:bg-black/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronRight className="size-5" />
            </button>

            <div className="absolute inset-x-0 bottom-3 z-10 flex items-center justify-center gap-1.5">
              {stories.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Show featured story ${i + 1}`}
                  aria-pressed={i === currentIndex}
                  onClick={() => setIndex(i)}
                  className="flex h-4 items-center justify-center rounded-full px-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <span
                    className={cn(
                      "h-1.5 rounded-full bg-white transition-all",
                      i === currentIndex ? "w-5" : "w-1.5 opacity-55 hover:opacity-80",
                    )}
                  />
                </button>
              ))}
            </div>
            <span className="pointer-events-none absolute bottom-3 right-4 z-10 text-[11px] font-medium tabular-nums text-white/80">
              {currentIndex + 1} / {stories.length}
            </span>
          </>
        )}
      </div>
    </section>
  );
}

export function TileCard({ item }: { item: Announcement }) {
  const firstTitle = item.ai.titles[0];
  const platform = firstTitle?.platform?.name ?? firstTitle?.platformText;
  const category =
    item.media_kind ?? (item.ai.category && item.ai.category !== "other" ? item.ai.category : null);

  return (
    <article className="group relative flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card transition-colors hover:bg-muted/40">
      <div className="relative h-44 shrink-0 overflow-hidden">
        <ArticleImage
          src={item.image_url}
          fallbackSrc={item.fallback_image_url}
          imageSource={item.image_source}
          sourceUrl={item.source_url}
          title={item.title}
          className="h-full w-full rounded-none transition-transform duration-500 motion-safe:group-hover:scale-105"
        />
        {platform && (
          <span className="absolute bottom-2 left-2 rounded-md bg-background/90 px-2 py-0.5 text-[11px] font-semibold text-foreground shadow-xs backdrop-blur-xs">
            {platform}
          </span>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col p-3.5">
        <PublisherLine item={item} />
        <h3 className="mt-2 line-clamp-3 text-[15px] font-semibold leading-snug tracking-tight group-hover:text-primary">
          <StoryLink
            item={item}
            className="after:absolute after:inset-0 focus:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {item.title}
          </StoryLink>
        </h3>
        {item.media_kind && item.ai.summary && (
          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{item.ai.summary}</p>
        )}
        <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-[11px] text-muted-foreground">
          <div className="flex flex-wrap items-center gap-1.5">
            {isFeaturedArticle(item) && <FeaturedBadge />}
            {item.ai.isOtt && <Badge variant="secondary">OTT</Badge>}
            {category && (
              <span className="capitalize text-muted-foreground">
                {category.replace(/_/g, " ")}
              </span>
            )}
          </div>
          <ArrowUpRight className="size-3.5 shrink-0 opacity-70 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </div>
      </div>
    </article>
  );
}

function engagementScore(story: Announcement): number {
  return (
    story.duplicate_count * 100 +
    (story.media_kind ? 20 : 0) +
    (story.editorial ? 15 : 0) +
    (isFeaturedArticle(story) ? 10 : 0) +
    Math.min(story.ai.titles.length, 3) * 3 +
    Math.min(story.ai.actors?.length ?? 0, 3) * 2 +
    (story.image_url ? 1 : 0)
  );
}

export function StoryWidget({
  stories,
  variant,
}: {
  stories: Announcement[];
  variant: "top" | "engaging";
}) {
  const [expanded, setExpanded] = useState(false);
  const [oldestFirst, setOldestFirst] = useState(false);
  const isEngaging = variant === "engaging";
  const heading = isEngaging ? "Top Engaging News" : "Top stories";

  const ordered = useMemo(() => {
    if (isEngaging) {
      const topIds = new Set(stories.slice(0, 3).map((s) => s.id));
      return [...stories].sort((a, b) => {
        const aHasDupes = a.duplicate_count > 0;
        const bHasDupes = b.duplicate_count > 0;
        if (aHasDupes !== bHasDupes) return aHasDupes ? -1 : 1;
        if (!aHasDupes && !bHasDupes) {
          const aInTop = topIds.has(a.id);
          const bInTop = topIds.has(b.id);
          if (aInTop !== bInTop) return aInTop ? 1 : -1;
        }
        return engagementScore(b) - engagementScore(a);
      });
    }
    return oldestFirst ? [...stories].reverse() : stories;
  }, [stories, isEngaging, oldestFirst]);

  const visible = ordered.slice(0, expanded ? 8 : 3);

  return (
    <section
      aria-label={heading}
      className="flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card"
    >
      <div className="flex items-center justify-between gap-2 border-b px-3.5 py-2.5">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          {isEngaging ? (
            <TrendingUp className="size-4 text-emerald-500" />
          ) : (
            <Flame className="size-4 text-orange-500" />
          )}
          {heading}
        </h2>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground"
              title={`${heading} options`}
              aria-label={`${heading} options`}
            >
              <MoreHorizontal className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {!isEngaging && (
              <DropdownMenuItem onSelect={() => setOldestFirst((v) => !v)}>
                {oldestFirst ? "Newest first" : "Oldest first"}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => setExpanded((v) => !v)}>
              {expanded ? "Show fewer stories" : "Show more stories"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex-1 divide-y px-3.5">
        {visible.length === 0 ? (
          <p className="py-6 text-sm text-muted-foreground">No stories available.</p>
        ) : (
          visible.map((story) => (
            <div key={story.id} className="py-3">
              <StoryLink
                item={story}
                className="block transition-colors hover:text-primary"
              >
                <PublisherLine item={story} />
                {isFeaturedArticle(story) && <FeaturedBadge />}
                <h3 className="mt-1.5 line-clamp-2 text-[13px] font-semibold leading-snug">
                  {story.title}
                </h3>
                {isEngaging && story.duplicate_count > 0 && (
                  <p className="mt-1 text-[11px] font-medium text-emerald-500">
                    +{story.duplicate_count} more source{story.duplicate_count > 1 ? "s" : ""}
                  </p>
                )}
              </StoryLink>
            </div>
          ))
        )}
      </div>

      <div className="flex items-center justify-between border-t px-3.5 py-2">
        <span className="text-[11px] text-muted-foreground">
          {isEngaging ? "Most covered stories" : "Latest headlines"}
        </span>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          {expanded ? "See less" : "See more"}
          <ArrowDown className={cn("size-3 transition-transform", expanded && "rotate-180")} />
        </button>
      </div>
    </section>
  );
}

export function NewsTileFeed({
  stories,
  spotlight,
  excludeStoryIds,
  topic: controlledTopic,
  onTopicChange,
  isRefetching,
  onRefresh,
  refreshNote,
  error,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
}: {
  stories: Announcement[];
  spotlight?: Announcement[];
  excludeStoryIds?: readonly string[];
  topic?: TileTopic;
  onTopicChange?: (topic: TileTopic) => void;
  isRefetching: boolean;
  onRefresh: () => void;
  refreshNote: string;
  error?: string;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
}) {
  const [uncontrolledTopic, setUncontrolledTopic] = useState<TileTopic>("all");
  const topic = controlledTopic ?? uncontrolledTopic;
  const setTopic = (next: TileTopic) => {
    if (onTopicChange) onTopicChange(next);
    else setUncontrolledTopic(next);
  };

  const filtered = useMemo(() => filterTileStories(stories, topic), [stories, topic]);
  const featured = useMemo(() => {
    if (spotlight !== undefined) return selectFeaturedSpotlight(spotlight);
    if (topic === "featured") return [];
    const withImages = filtered.filter((s) => Boolean(s.image_url)).slice(0, 7);
    if (withImages.length > 0) return withImages;
    return filtered.slice(0, 1);
  }, [filtered, spotlight, topic]);

  const featuredIds = useMemo(() => new Set([...featured.map((s) => s.id), ...(excludeStoryIds ?? [])]), [featured, excludeStoryIds]);
  const gridStories = useMemo(
    () => topic === "featured" ? filtered : filtered.filter((s) => !featuredIds.has(s.id)),
    [filtered, featuredIds, topic],
  );

  const row1Cards = gridStories.slice(0, 2);
  const row2Cards = gridStories.slice(2, 4);
  const remainingCards = gridStories.slice(4);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
        <div
          role="group"
          aria-label="Filter stories by topic"
          className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto"
        >
          {TILE_TOPICS.map((t) => {
            const active = topic === t.value;
            return (
              <button
                key={t.value}
                type="button"
                aria-pressed={active}
                onClick={() => setTopic(t.value)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary/70 text-muted-foreground hover:bg-secondary hover:text-foreground",
                )}
              >
                {t.value === "all" && <Sparkles className="size-3.5" />}
                {t.label}
              </button>
            );
          })}
        </div>

        {topic !== "box_office" && (
          <div className="flex items-center gap-3">
            {refreshNote && (
              <span role="status" className="text-xs text-muted-foreground">
                {refreshNote}
              </span>
            )}
            <Button
              type="button"
              size="sm"
              onClick={onRefresh}
              disabled={isRefetching}
              className="rounded-full bg-blue-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              <RefreshCw className={cn("size-3.5", isRefetching && "motion-safe:animate-spin")} />
              {isRefetching ? "Refreshing…" : "Refresh stories"}
            </Button>
          </div>
        )}
      </div>

      {topic === "box_office" ? (
        <div className="space-y-6">
          <IndiaBoxOfficeWidgets />
          <BoxOfficeWidget />
        </div>
      ) : (
        <>
          {error && (
            <p className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
              {error}
            </p>
          )}

          {filtered.length === 0 && featured.length === 0 && !error ? (
            <p className="py-16 text-center text-muted-foreground">
              {topic === "media"
                ? "No trailers, teasers, or poster reveals yet."
                : "No published stories match this filter yet."}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FeaturedCarousel key={featured[0]?.id} stories={featured} />
              {row1Cards.map((item) => (
                <TileCard key={item.id} item={item} />
              ))}

              <StoryWidget stories={filtered} variant="top" />
              {row2Cards.map((item) => (
                <TileCard key={item.id} item={item} />
              ))}
              <StoryWidget stories={filtered} variant="engaging" />

              {remainingCards.map((item) => (
                <TileCard key={item.id} item={item} />
              ))}
            </div>
          )}

          {hasNextPage && (
            <div className="flex justify-center pt-4">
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
        </>
      )}
    </div>
  );
}
