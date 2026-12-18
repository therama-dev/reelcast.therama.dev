import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, ExternalLink, Play, Sparkles } from "lucide-react";
import { format, formatDistanceToNowStrict, isValid, parseISO } from "date-fns";
import { ActorChip } from "@/components/ActorChip";
import { AwardBadges } from "@/components/AwardBadges";
import { ArticleVideoPlayer } from "@/components/ArticleVideoPlayer";
import { ArticleImage } from "@/components/ArticleImage";
import { ImportedArticleSource } from "@/components/ImportedArticleSource";
import { ArticleShareMenu } from "@/components/ArticleShareMenu";
import { PostReactions } from "@/components/PostReactions";
import { DigestSignup } from "@/components/digest/DigestSignup";
import { FeaturedBadge } from "@/components/FeaturedBadge";
import { OriginalBadge } from "@/components/OriginalBadge";
import { ArticleBody } from "@/components/ArticleBody";
import { ArticleGallery } from "@/components/ArticleGallery";
import { NewsCard } from "@/components/NewsCard";
import { VideoEmbedFrame } from "@/components/VideoEmbedFrame";
import { getVideoEmbedUrl } from "@/lib/video-embed";
import { isFeaturedArticle, isOttRoundup, type Announcement } from "@/lib/movies.types";
import { getPublishedArticleVideo } from "@/lib/movies.functions";
import { announcementQuery, relatedAnnouncementsQuery } from "@/lib/queries";

export const Route = createFileRoute("/article/$id")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(announcementQuery(params.id)),
  head: ({ loaderData }) => {
    const article = loaderData?.data;
    const title = article ? `${article.title} — Reelcast` : "Article — Reelcast";
    const description =
      article?.ai.summary || "Entertainment news & OTT release updates on Reelcast.";
    const ogImage = article?.image_url
      ? `https://ott-api.therama.dev/api/v1/announcements/${article.id}/share-image.jpg`
      : "https://reelcast.therama.dev/fb_poster_v1.png";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:type", content: "article" },
        { property: "og:title", content: article?.title || "Reelcast" },
        { property: "og:description", content: description },
        { property: "og:image", content: ogImage },
        { name: "twitter:image", content: ogImage },
      ],
    };
  },
  component: ArticlePage,
});

function ArticlePage() {
  const { id } = Route.useParams();
  const { data: result } = useSuspenseQuery(announcementQuery(id));
  const article = result.data;
  const { data: articleVideo } = useQuery({
    queryKey: ["article-video", id],
    queryFn: () => getPublishedArticleVideo({ data: { id } }),
    enabled: Boolean(article),
    refetchOnWindowFocus: true,
  });
  const player = articleVideo && <ArticleVideoPlayer key={articleVideo.revision} media={articleVideo} />;
  const importedSource = article?.editorial?.source;
  const roundup = article ? isOttRoundup(article) : false;
  const generatedAt = article?.ai.analyzedAt ? formatGeneratedTime(article.ai.analyzedAt) : null;
  const embedUrl = article && article.media_kind !== "poster" ? getVideoEmbedUrl(article.source_url) : null;
  const isVideo = Boolean(embedUrl || (article?.media_kind && article.media_kind !== "poster"));
  const analysisPending = isVideo && !article?.ai.provider && !generatedAt;
  const providerName = embedUrl ? VIDEO_PROVIDERS[new URL(embedUrl).hostname] : undefined;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
      <Link
        to="/"
        search={article?.media_kind ? { topic: "media" } : {}}
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        {article?.media_kind ? "Trailers, teasers & posters" : "All articles"}
      </Link>

      {!article ? (
        <section className="rounded-lg border bg-card p-6 sm:p-8" aria-live="polite">
          <h1 className="font-display text-2xl font-bold">Article unavailable</h1>
          <p className="mt-2 text-muted-foreground">
            {result.error ?? "This article could not be found."}
          </p>
        </section>
      ) : (
        <article>
          <header>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-foreground">
                  {roundup ? "Reelcast Editorial" : article.publisher || article.source_name}
                </span>
                {article.published_at && <span aria-hidden="true">·</span>}
                {article.published_at && <PublishedTime value={article.published_at} />}
                {article.original && <OriginalBadge overlay={false} />}
                {isFeaturedArticle(article) && <FeaturedBadge />}
                {article.ai.isOtt && (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                    OTT
                  </span>
                )}
                <AwardBadges tags={article.award_tags} />
                {!roundup && article.ai.category && article.ai.category !== "other" && (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium capitalize text-secondary-foreground">
                    {article.ai.category.replace(/_/g, " ")}
                  </span>
                )}
              </div>
            </div>
            <h1 className="font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              {article.title}
            </h1>
            <div className="mt-4 flex flex-wrap items-start justify-between gap-2">
              <PostReactions key={article.id} articleId={article.id} surface="article" />
              <ArticleShareMenu
                articleId={article.id}
                title={article.title}
                summary={article.ai.summary}
              />
            </div>
          </header>

          {articleVideo?.placement === "after-title" && player}
          {article.editorial?.media?.length ? (
            <ArticleGallery media={article.editorial.media} title={article.title} original={article.original === true} />
          ) : (
            <ArticleMedia key={article.id} article={article} embedUrl={embedUrl} />
          )}
          {isVideo && !embedUrl && (
            <p className="mt-2 text-sm text-muted-foreground">In-app playback is unavailable for this video.</p>
          )}

          <section className="mt-7 rounded-lg border bg-card p-5 sm:p-7" aria-labelledby="summary">
            <h2 id="summary" className="flex items-center gap-2 font-display text-xl font-semibold">
              <Sparkles className="size-4 text-primary" />
              {article.editorial ? "Article" : roundup ? "OTT roundup" : analysisPending ? "Publisher description" : isVideo ? "AI analysis" : "Article summary"}
            </h2>
            {analysisPending && (
              <p className="mt-2 text-sm text-muted-foreground">AI analysis is pending.</p>
            )}
            {article.editorial ? (
              <div className="space-y-4">
                <ArticleBody body={article.editorial.body} />
                {article.editorial.ctaUrl && article.editorial.ctaLabel && (
                  <a href={article.editorial.ctaUrl} className="inline-block font-medium text-primary underline">
                    {article.editorial.ctaLabel}
                  </a>
                )}
              </div>
            ) : article.ai.summary ? (
              <>
                <p className="mt-3 whitespace-pre-line leading-relaxed text-foreground/90">
                  {article.ai.summary}
                </p>
                {!roundup && !analysisPending && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Summary by {article.ai.modelName ?? article.ai.model ?? "AI"}
                    {generatedAt && <> · generated {generatedAt}</>}.
                  </p>
                )}
              </>
            ) : (
              <p className="mt-3 text-muted-foreground">
                {analysisPending ? "The publisher did not provide a description." : "A summary is not available yet."}
              </p>
            )}
          </section>

          {articleVideo?.placement === "after-summary" && player}

          {article.ai.titles.length > 0 && (
            <section className="mt-6" aria-labelledby="mentioned-titles">
              <h2 id="mentioned-titles" className="text-sm font-semibold">
                {roundup ? "Release highlights" : article.media_kind ? "Title & release details" : "Titles mentioned"}
              </h2>
              <ul className="mt-2 flex flex-wrap gap-2">
                {article.ai.titles.map((title) => {
                  const platform = title.platform?.name ?? title.platformText;
                  const parsedDate = title.releaseDate ? parseISO(title.releaseDate) : null;
                  const releaseDate = parsedDate && isValid(parsedDate)
                    ? format(parsedDate, "d MMM yyyy")
                    : title.dateText;
                  return (
                    <li
                      key={`${title.title}-${platform}`}
                      className="rounded-full border border-primary/30 px-3 py-1 text-sm"
                    >
                      {title.title}
                      {platform && <span className="text-muted-foreground"> · {platform}</span>}
                      {(roundup || article.media_kind) && releaseDate && (
                        <span className="text-muted-foreground"> · Release {releaseDate}</span>
                      )}
                      {(roundup || article.media_kind) && title.languages?.length > 0 && (
                        <span className="text-muted-foreground"> · {title.languages.join(", ")}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {(article.ai.actors?.length ?? 0) > 0 && (
            <section className="mt-6" aria-labelledby="tagged-actors">
              <h2 id="tagged-actors" className="text-sm font-semibold">
                Actors mentioned
              </h2>
              <ul className="mt-2 flex flex-wrap gap-2">
                {article.ai.actors!.map((actor) => (
                  <li key={actor.tmdbId}>
                    <ActorChip actor={actor} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {importedSource ? (
            <ImportedArticleSource source={importedSource} />
          ) : article.original && !roundup ? null : roundup ? (
            <Link to="/ott" className="mt-8 inline-flex items-center gap-2 rounded-md border px-4 py-2.5 text-sm font-semibold hover:bg-muted">
              Browse the full OTT calendar
            </Link>
          ) : (
            <a
              href={article.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-8 inline-flex items-center gap-2 rounded-md border px-4 py-2.5 text-sm font-semibold hover:bg-muted"
            >
              {isVideo
                ? providerName ? `Watch on ${providerName}` : "Watch original video"
                : `${article.media_kind === "poster" ? "View" : "Read"} original at ${roundup ? "Reelcast Editorial" : article.publisher || article.source_name}`}
              <ExternalLink className="size-4" aria-hidden="true" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </article>
      )}
      {article && <DigestSignup className="mt-10" />}
      {article && <RelatedArticles articleId={article.id} />}
    </main>
  );
}

const VIDEO_PROVIDERS: Record<string, string> = {
  "www.youtube-nocookie.com": "YouTube",
  "player.vimeo.com": "Vimeo",
  "www.dailymotion.com": "Dailymotion",
  "geo.dailymotion.com": "Dailymotion",
};

export function ArticleMedia({ article, embedUrl }: { article: Announcement; embedUrl: string | null }) {
  const [playing, setPlaying] = useState(false);
  const isPoster = article.media_kind === "poster";

  if (embedUrl && playing) {
    return <VideoEmbedFrame src={embedUrl} title={article.title} className="mt-6" />;
  }

  const image = (
    <ArticleImage
      src={article.image_url}
      fallbackSrc={article.fallback_image_url}
      imageSource={article.image_source}
      sourceUrl={article.source_url}
      title={article.title}
      priority
      fit={isPoster ? "contain" : "cover"}
      className={isPoster ? "aspect-[4/3] max-h-[70dvh] w-full rounded-lg" : "aspect-video w-full rounded-lg"}
    />
  );
  const artwork = article.original ? <div className="relative">{image}<OriginalBadge /></div> : image;

  return (
    <div className="mt-6">
      {embedUrl ? (
        <button
          type="button"
          className="group relative block w-full cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          onClick={() => setPlaying(true)}
          aria-label={`Play ${article.title}`}
        >
          {artwork}
          <span
            className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/25 group-hover:bg-black/40"
            aria-hidden="true"
          >
            <span className="rounded-full bg-black/75 p-4 text-white">
              <Play className="size-7 fill-current" />
            </span>
          </span>
        </button>
      ) : artwork}
    </div>
  );
}

export function RelatedArticles({ articleId }: { articleId: string }) {
  const { data, isPending } = useQuery(relatedAnnouncementsQuery(articleId));
  const items = data?.data ?? [];
  if (!isPending && items.length === 0) return null;

  return (
    <section aria-labelledby="related-articles" className="mt-12 border-t pt-8">
      <h2 id="related-articles" className="mb-4 font-display text-xl font-semibold">
        Related articles
      </h2>
      {isPending ? (
        <div className="space-y-3" role="status" aria-label="Loading related articles">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-lg border bg-muted/40" />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <NewsCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </section>
  );
}

function formatGeneratedTime(value: string): string | null {
  const date = parseISO(value);
  if (!isValid(date)) return null;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZoneName: "short",
  }).format(date);
}

function PublishedTime({ value }: { value: string }) {
  const date = parseISO(value);
  if (!isValid(date)) return null;
  return (
    <time dateTime={value} title={format(date, "d MMM yyyy, h:mm a")}>
      <span suppressHydrationWarning>{formatDistanceToNowStrict(date, { addSuffix: true })}</span>
    </time>
  );
}
