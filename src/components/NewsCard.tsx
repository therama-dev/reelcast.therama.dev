import { useState } from "react";
import { format, formatDistanceToNowStrict, parseISO } from "date-fns";
import { ArrowRight, Sparkles } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { AwardBadges } from "@/components/AwardBadges";
import { FeaturedBadge } from "@/components/FeaturedBadge";
import { OriginalBadge } from "@/components/OriginalBadge";
import { Badge } from "@/components/ui/badge";
import { ActorChip } from "@/components/ActorChip";
import { ArticleImage } from "@/components/ArticleImage";
import { isFeaturedArticle, type Announcement } from "@/lib/movies.types";
import { cn } from "@/lib/utils";

// Card layout follows news.therama.dev's StoryCard: source + time line, headline,
// AI summary, chips, image on the right, and an internal article link.

const COLORS = [
  "bg-indigo-500",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-rose-500",
  "bg-sky-500",
  "bg-violet-500",
  "bg-teal-500",
];

export function domainOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

/** Publisher favicon with a coloured monogram fallback. */
export function SourceFavicon({
  domain,
  name,
  size = 16,
}: {
  domain: string;
  name: string;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const style = { width: size, height: size };
  if (failed || !domain) {
    const color = COLORS[(name.charCodeAt(0) || 0) % COLORS.length];
    return (
      <span
        aria-hidden="true"
        style={{ ...style, fontSize: Math.max(9, size * 0.55) }}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white",
          color,
        )}
      >
        {name.charAt(0).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      style={style}
      className="shrink-0 rounded-sm"
    />
  );
}

export function NewsCard({ item }: { item: Announcement }) {
  const queryClient = useQueryClient();
  const { ai } = item;
  const source = item.publisher || item.source_name;
  const published = item.published_at ? parseISO(item.published_at) : null;
  const titles = ai.titles.slice(0, 3);
  const actors = (ai.actors ?? []).slice(0, 4);
  const totalActors = ai.actors?.length ?? 0;
  const cacheArticle = () => {
    queryClient.setQueryData(["announcement", item.id], { data: item });
  };
  return (
    <article className="group relative flex gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-muted/50">
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground/80">
            <SourceFavicon domain={domainOf(item.source_url)} name={source} />
            {source}
          </span>
          {published && (
            <>
              <span aria-hidden="true">·</span>
              <time
                dateTime={item.published_at}
                title={format(published, "d MMM yyyy, h:mm a")}
                suppressHydrationWarning
              >
                {formatDistanceToNowStrict(published, { addSuffix: true })}
              </time>
            </>
          )}
          {item.duplicate_count > 0 && (
            <span className="text-primary">
              +{item.duplicate_count} more source{item.duplicate_count > 1 ? "s" : ""}
            </span>
          )}
          {isFeaturedArticle(item) && <FeaturedBadge />}
          {ai.isOtt && <Badge variant="secondary">OTT</Badge>}
          <AwardBadges tags={item.award_tags} />
          {ai.category && ai.category !== "other" && (
            <Badge variant="secondary" className="capitalize">
              {ai.category.replace(/_/g, " ")}
            </Badge>
          )}
        </div>
        <h3 className="line-clamp-3 text-base font-semibold leading-snug tracking-tight sm:text-lg">
          {/* The whole card is clickable via this stretched link. */}
          <Link
            to="/article/$id"
            params={{ id: item.id }}
            onClick={cacheArticle}
            className="after:absolute after:inset-0 after:rounded-lg focus:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {item.title}
          </Link>
        </h3>
        {ai.summary && (
          <p className="mt-1.5 line-clamp-3 text-sm text-muted-foreground">
            <Sparkles
              className="mr-1 inline h-3.5 w-3.5 -translate-y-px text-primary"
              aria-label="AI summary"
            />
            {ai.summary}
          </p>
        )}
        {titles.length > 0 && (
          <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Titles mentioned">
            {titles.map((t) => {
              const platform = t.platform?.name ?? t.platformText;
              return (
                <li
                  key={`${t.title}-${platform}`}
                  className="inline-flex items-center rounded-full border border-primary/30 px-2 py-0.5 text-xs font-medium text-foreground/80"
                >
                  {t.title}
                  {platform && <span className="ml-1 text-muted-foreground">· {platform}</span>}
                </li>
              );
            })}
            {ai.titles.length > titles.length && (
              <li className="px-1 text-xs text-muted-foreground">
                +{ai.titles.length - titles.length}
              </li>
            )}
          </ul>
        )}
        {actors.length > 0 && (
          <ul className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Tagged actors">
            {actors.map((actor) => (
              <li key={actor.tmdbId}>
                <ActorChip actor={actor} />
              </li>
            ))}
            {totalActors > actors.length && (
              <li className="px-1 text-xs text-muted-foreground">+{totalActors - actors.length}</li>
            )}
          </ul>
        )}
      </div>
      <div className="relative self-center">
        <ArticleImage
          src={item.image_url}
          fallbackSrc={item.fallback_image_url}
          imageSource={item.image_source}
          sourceUrl={item.source_url}
          title={item.title}
          className="h-20 w-24 sm:h-24 sm:w-36"
        />
        {item.original && <OriginalBadge className="left-1 top-1 px-1.5 text-[9px]" />}
      </div>
      <Link
        to="/article/$id"
        params={{ id: item.id }}
        onClick={cacheArticle}
        className="relative z-10 -mr-1 -mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label="Open article"
        title="Open article"
      >
        <ArrowRight className="h-4 w-4" />
      </Link>
    </article>
  );
}
