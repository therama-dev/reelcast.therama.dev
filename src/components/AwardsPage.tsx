import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { AwardsBoard, type AwardsSearch } from "@/components/AwardsBoard";
import type { AwardTopic } from "@/lib/movies.types";
import { awardArticlesQuery, awardEventQuery } from "@/lib/queries";

export function validateAwardsSearch(search: Record<string, unknown>): AwardsSearch {
  const text = (key: string) => {
    const value = search[key];
    return typeof value === "string" && value.trim() ? value.trim().slice(0, 120) : undefined;
  };
  const group = text("group");
  const category = text("category");
  const title = text("title");
  return {
    ...(group === "film" || group === "tv" || group === "podcast" ? { group } : {}),
    ...(category ? { category } : {}),
    ...(title ? { title } : {}),
  };
}

export function awardsHead(name: string) {
  const title = `${name} nominations and news — Reelcast`;
  const description = `${name} nominations, shortlists and the latest awards-season stories.`;
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:image", content: "https://reelcast.therama.dev/fb_poster_v1.png" },
      { name: "twitter:image", content: "https://reelcast.therama.dev/fb_poster_v1.png" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}

export function AwardsPage({
  topic,
  name,
  search,
  onSearch,
}: {
  topic: AwardTopic;
  name: string;
  search: AwardsSearch;
  onSearch: (next: AwardsSearch) => void;
}) {
  const event = useQuery(awardEventQuery(topic));
  const articles = useInfiniteQuery({
    ...awardArticlesQuery(topic, search.title),
    placeholderData: keepPreviousData,
  });

  return (
    <AwardsBoard
      name={name}
      event={event.data?.data ?? null}
      eventError={event.data?.error}
      search={search}
      onSearch={onSearch}
      articles={articles.data?.pages.flatMap((page) => page.data) ?? []}
      articlesError={articles.data?.pages.find((page) => page.error)?.error}
      isLoading={articles.isPending}
      isRefreshing={articles.isRefetching}
      onRefresh={() => {
        void articles.refetch();
        void event.refetch();
      }}
      hasNextPage={Boolean(articles.hasNextPage)}
      isFetchingNextPage={articles.isFetchingNextPage}
      onLoadMore={() => void articles.fetchNextPage()}
    />
  );
}
