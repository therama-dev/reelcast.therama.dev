import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, Play, Sparkles } from "lucide-react";
import { format, formatDistanceToNowStrict, isValid, parseISO } from "date-fns";
import { ActorChip } from "@/components/ActorChip";
import { ArticleImage } from "@/components/ArticleImage";
import { ArticleShareMenu } from "@/components/ArticleShareMenu";
import { NewsCard } from "@/components/NewsCard";
import { VideoPlayerDialog } from "@/components/VideoPlayerDialog";
import { getVideoEmbedUrl } from "@/lib/video-embed";
import { announcementQuery, relatedAnnouncementsQuery } from "@/lib/queries";

export const Route = createFileRoute("/article/$id")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(announcementQuery(params.id)),
  head: ({ loaderData }) => {
    const article = loaderData?.data;
    const title = article ? `${article.title} — Reelcast` : "Article — Reelcast";
    const description =
      article?.ai.summary || "Entertainment news & OTT release updates on Reelcast.";
    const ogImage = article?.image_url || "https://reelcast.therama.dev/fb_poster_v1.png";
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
  const generatedAt = article?.ai.analyzedAt ? formatGeneratedTime(article.ai.analyzedAt) : null;
  const isVideo = article && (
    (article.media_kind && article.media_kind !== "poster") || getVideoEmbedUrl(article.source_url)
  );
  const actionClass = "mt-8 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90";

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
      <Link
        to="/"
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        All articles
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
                  {article.publisher || article.source_name}
                </span>
                {article.published_at && <span aria-hidden="true">·</span>}
                {article.published_at && <PublishedTime value={article.published_at} />}
                {article.ai.isOtt && (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                    OTT
                  </span>
                )}
                {article.ai.category && article.ai.category !== "other" && (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium capitalize text-secondary-foreground">
                    {article.ai.category.replace(/_/g, " ")}
                  </span>
                )}
              </div>
              <ArticleShareMenu
                articleId={article.id}
                title={article.title}
                summary={article.ai.summary}
              />
            </div>
            <h1 className="font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              {article.title}
            </h1>
          </header>

          <ArticleImage
            src={article.image_url}
            fallbackSrc={article.fallback_image_url}
            imageSource={article.image_source}
            sourceUrl={article.source_url}
            title={article.title}
            priority
            className="mt-6 aspect-video w-full rounded-lg"
          />

          <section className="mt-7 rounded-lg border bg-card p-5 sm:p-7" aria-labelledby="summary">
            <h2 id="summary" className="flex items-center gap-2 font-display text-xl font-semibold">
              <Sparkles className="size-4 text-primary" />
              Article summary
            </h2>
            {article.ai.summary ? (
              <>
                <p className="mt-3 whitespace-pre-line leading-relaxed text-foreground/90">
                  {article.ai.summary}
                </p>
                <p className="mt-3 text-xs text-muted-foreground">
                  Summary by {article.ai.modelName ?? article.ai.model ?? "AI"}
                  {generatedAt && <> · generated {generatedAt}</>}. AI-generated from the original
                  article; read it for full details.
                </p>
              </>
            ) : (
              <p className="mt-3 text-muted-foreground">A summary is not available yet.</p>
            )}
          </section>

          {article.ai.titles.length > 0 && (
            <section className="mt-6" aria-labelledby="mentioned-titles">
              <h2 id="mentioned-titles" className="text-sm font-semibold">
                Titles mentioned
              </h2>
              <ul className="mt-2 flex flex-wrap gap-2">
                {article.ai.titles.map((title) => {
                  const platform = title.platform?.name ?? title.platformText;
                  return (
                    <li
                      key={`${title.title}-${platform}`}
                      className="rounded-full border border-primary/30 px-3 py-1 text-sm"
                    >
                      {title.title}
                      {platform && <span className="text-muted-foreground"> · {platform}</span>}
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

          {isVideo ? (
            <VideoPlayerDialog
              title={article.title}
              source={article.source_url}
              trigger={
                <button type="button" className={actionClass}>
                  <Play className="size-4" /> Watch video
                </button>
              }
            />
          ) : (
            <a href={article.source_url} target="_blank" rel="noopener noreferrer" className={actionClass}>
              Read original at {article.publisher || article.source_name}
              <ExternalLink className="size-4" />
            </a>
          )}
        </article>
      )}
      {article && <RelatedArticles articleId={article.id} />}
    </main>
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
      {formatDistanceToNowStrict(date, { addSuffix: true })}
    </time>
  );
}
