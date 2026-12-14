import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { ArrowUpRight, Calendar, Clapperboard, Film, Newspaper, Tv } from "lucide-react";
import { ArticleImage } from "@/components/ArticleImage";
import { PostReactions } from "@/components/PostReactions";
import { Button } from "@/components/ui/button";
import { announcementsInfiniteQuery, NEWS_DEFAULT_PER_PAGE } from "@/lib/queries";

export const Route = createFileRoute("/links")({
  loader: ({ context }) =>
    context.queryClient.ensureInfiniteQueryData(announcementsInfiniteQuery(NEWS_DEFAULT_PER_PAGE)),
  head: () => ({
    meta: [
      { title: "Reelcast Links — Latest Film & OTT Stories" },
      {
        name: "description",
        content: "Tap any story from @reelcast2026 to read the full summary and release details.",
      },
    ],
  }),
  component: LinksPage,
});

function LinksPage() {
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage } = useSuspenseInfiniteQuery(
    announcementsInfiniteQuery(NEWS_DEFAULT_PER_PAGE),
  );

  const stories = data.pages.flatMap((page) => page.data);

  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <header className="mb-6 flex flex-col items-center text-center">
        <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 ring-1 ring-primary/20">
          <Clapperboard className="size-6 text-primary" />
        </div>
        <h1 className="font-display text-2xl font-bold tracking-tight">@reelcast2026</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Indian OTT releases, theatrical listings &amp; entertainment news.
        </p>

        <nav
          aria-label="Quick links"
          className="mt-4 flex flex-wrap items-center justify-center gap-2"
        >
          <Button asChild size="sm" variant="secondary" className="rounded-full">
            <Link to="/ott">
              <Tv className="size-3.5" />
              OTT Releases
            </Link>
          </Button>
          <Button asChild size="sm" variant="secondary" className="rounded-full">
            <Link to="/now-showing">
              <Film className="size-3.5" />
              Now Showing
            </Link>
          </Button>
          <Button asChild size="sm" variant="secondary" className="rounded-full">
            <Link to="/calendar">
              <Calendar className="size-3.5" />
              Calendar
            </Link>
          </Button>
          <Button asChild size="sm" variant="secondary" className="rounded-full">
            <Link to="/">
              <Newspaper className="size-3.5" />
              All Articles
            </Link>
          </Button>
        </nav>
      </header>

      <section aria-label="Recent stories" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {stories.map((item) => (
          <article key={item.id} className="overflow-hidden rounded-xl border bg-card">
            <Link
              to="/article/$id"
              params={{ id: item.id }}
              search={{ utm_source: "instagram", utm_medium: "bio" } as Record<string, string>}
              className="group block transition-colors hover:bg-muted/40"
            >
              <div className="relative aspect-square overflow-hidden">
                <ArticleImage
                  src={item.image_url}
                  fallbackSrc={item.fallback_image_url}
                  imageSource={item.image_source}
                  sourceUrl={item.source_url}
                  title={item.title}
                  className="h-full w-full rounded-none transition-transform duration-500 motion-safe:group-hover:scale-105"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                <ArrowUpRight className="absolute right-2 top-2 size-4 text-white/80 opacity-0 transition-opacity group-hover:opacity-100" />
                <div className="absolute inset-x-2.5 bottom-2.5">
                  <p className="text-[10px] font-medium text-white/75">
                    {item.publisher || item.source_name}
                  </p>
                  <h2 className="mt-0.5 line-clamp-3 text-xs font-semibold leading-snug text-white">
                    {item.title}
                  </h2>
                </div>
              </div>
            </Link>
            <PostReactions articleId={item.id} className="m-2" />
          </article>
        ))}
      </section>

      {hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button
            type="button"
            variant="outline"
            onClick={() => void fetchNextPage()}
            disabled={isFetchingNextPage}
            className="rounded-full px-6"
          >
            {isFetchingNextPage ? "Loading more…" : "Load more stories"}
          </Button>
        </div>
      )}
    </main>
  );
}
