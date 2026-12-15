import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FeaturedCarousel, filterTileStories, NewsTileFeed, selectFeaturedSpotlight } from "@/components/NewsTileFeed";
import { ThemeProvider, useTheme } from "@/lib/theme";
import type { Announcement } from "@/lib/movies.types";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({
      children,
      params,
      to,
      ...rest
    }: {
      children: ReactNode;
      params?: Record<string, string>;
      to: string;
      [key: string]: unknown;
    }) => {
      let href = to;
      if (params?.["id"]) href = href.replace("$id", params["id"]);
      return (
        <a href={href} {...rest}>
          {children}
        </a>
      );
    },
  };
});

function makeAnnouncement(
  id: string,
  title: string,
  overrides?: Partial<Announcement> & {
    status?: string;
    isOtt?: boolean;
    tag?: Announcement["ai"]["tag"];
    category?: string;
  },
): Announcement {
  return {
    id,
    title,
    source_url: overrides?.source_url ?? `https://example.com/${id}`,
    ...(overrides?.featured !== undefined ? { featured: overrides.featured } : {}),
    ...(overrides?.featured_topics ? { featured_topics: overrides.featured_topics } : {}),
    ...(overrides?.featured_priority !== undefined ? { featured_priority: overrides.featured_priority } : {}),
    media_kind: overrides?.media_kind ?? null,
    published_at: "2026-12-08T06:00:00.000Z",
    source_name: "Film Express",
    publisher: "Film Express",
    duplicate_count: overrides?.duplicate_count ?? 0,
    image_url:
      overrides?.image_url !== undefined ? overrides.image_url : `https://img.example/${id}.jpg`,
    ai: {
      status: overrides?.status ?? "done",
      isOtt: overrides?.isOtt ?? true,
      category: overrides?.category ?? "ott_announcement",
      ...(overrides?.tag ? { tag: overrides.tag } : {}),
      summary: "Summary text",
      titles: [],
    },
  };
}

function renderWithQuery(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
}

describe("NewsTileFeed", () => {
  it("shows articles mapped with removed tags under All stories", () => {
    const article: Announcement = {
      ...makeAnnouncement("manual", "An editorial article", { tag: "ott" }),
      editorial_sections: ["ott", "theatrical"],
    };
    const castingArticle = makeAnnouncement("casting-1", "Casting update", { tag: "casting" });
    const articlesOnly = { ...article, id: "articles-only", editorial_sections: [] };
    expect(filterTileStories([article, castingArticle, articlesOnly], "all")).toEqual([
      article,
      castingArticle,
      articlesOnly,
    ]);
  });

  it("features Doomsday stories and Reelcast OTT roundups and deduplicates headlines", () => {
    const marvel = makeAnnouncement("a", "Marvel film news", { featured: true, featured_priority: 1 });
    const doomsday = makeAnnouncement("b", "Avengers: Doomsday trailer", {
      featured: true, featured_topics: ["avengers-doomsday"], featured_priority: 2, image_url: null, media_kind: "trailer",
    });
    const copy = makeAnnouncement("c", "Avengers Doomsday trailer", { featured: true, featured_topics: ["avengers-doomsday"], featured_priority: 2 });
    const regular = makeAnnouncement("d", "Another film");
    const roundup = makeAnnouncement("e", "New on the OTT calendar", {
      featured: true, featured_topics: ["ott-roundup"], featured_priority: 1,
    });
    expect(selectFeaturedSpotlight([roundup, marvel, doomsday, copy])).toEqual([roundup, doomsday]);
    const original = makeAnnouncement("f", "Find what’s playing in more cities", {
      featured: true,
      featured_topics: [],
      featured_priority: 1,
    });
    expect(filterTileStories([roundup, marvel, doomsday, regular, original], "featured")).toEqual([
      roundup,
      doomsday,
      original,
    ]);
    expect(filterTileStories([doomsday, regular], "media")).toEqual([doomsday]);
  });

  it("excludes pending (analysing) articles and filters by topic", () => {
    const doneOtt = makeAnnouncement("1", "OTT Done Story", { status: "done", isOtt: true });
    const doneTheatrical = makeAnnouncement("2", "Theatrical Done Story", {
      status: "done",
      isOtt: false,
    });
    const pending = makeAnnouncement("3", "Pending Story", { status: "pending", isOtt: true });

    expect(filterTileStories([doneOtt, doneTheatrical, pending], "all").map((s) => s.id)).toEqual([
      "1",
      "2",
    ]);

    const taggedTrailer = makeAnnouncement("4", "Trailer Story", {
      status: "done",
      isOtt: false,
      tag: "trailer",
      media_kind: "trailer",
    });
    const mislabeledReview = makeAnnouncement("6", "Ending explained", { tag: "trailer" });
    const taggedCasting = makeAnnouncement("5", "Casting Story", {
      status: "done",
      isOtt: false,
      tag: "casting",
    });
    const teaser = makeAnnouncement("7", "Official teaser", { media_kind: "teaser" });
    const poster = makeAnnouncement("8", "First-look poster unveiled", { media_kind: "poster" });
    const motionPoster = makeAnnouncement("9", "Official motion poster", { media_kind: "motion_poster" });
    expect(
      filterTileStories(
        [doneOtt, taggedTrailer, taggedCasting, mislabeledReview, teaser, poster, motionPoster],
        "media",
      ).map((s) => s.id),
    ).toEqual(["4", "7", "8", "9"]);
    expect(
      filterTileStories([doneOtt, taggedTrailer, taggedCasting], "all").map((s) => s.id),
    ).toEqual(["1", "4", "5"]);

    const boxOfficeStory = makeAnnouncement("10", "Box Office Record", {
      status: "done",
      category: "box_office",
    });
    expect(
      filterTileStories([doneOtt, boxOfficeStory], "box_office").map((s) => s.id),
    ).toEqual(["10"]);
  });

  it.each(["trailer", "teaser", "motion_poster", "poster"] as const)(
    "opens %s cards by their Reelcast article ID",
    (kind) => {
      const item = makeAnnouncement("existing-id", "Official media", { media_kind: kind });
      renderWithQuery(
        <NewsTileFeed
          stories={[item]}
          topic="media"
          isRefetching={false}
          onRefresh={() => {}}
          refreshNote=""
          hasNextPage={false}
          isFetchingNextPage={false}
          onLoadMore={() => {}}
        />,
      );
      const links = screen.getAllByRole("link", { name: item.title });
      for (const link of links) expect(link).toHaveAttribute("href", "/article/existing-id");
      expect(screen.getByText("Summary text")).toBeInTheDocument();
    },
  );

  it("renders carousel arrows, Refresh stories button, Top stories, and Top Engaging News", () => {
    const stories = [
      makeAnnouncement("a1", "Spotlight Hero 1", { duplicate_count: 1 }),
      makeAnnouncement("a2", "Spotlight Hero 2", { duplicate_count: 8 }),
      makeAnnouncement("a3", "Grid Story 3", { duplicate_count: 3 }),
      makeAnnouncement("a4", "Pending Hidden Story", { status: "pending" }),
    ];
    const onRefresh = vi.fn();

    renderWithQuery(
      <NewsTileFeed
        stories={stories}
        isRefetching={false}
        onRefresh={onRefresh}
        refreshNote=""
        hasNextPage={false}
        isFetchingNextPage={false}
        onLoadMore={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "All stories" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Featured" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Trailers, Teasers & Posters" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Box Office" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "OTT & Streaming" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Theatrical" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Casting & News" })).not.toBeInTheDocument();

    expect(screen.queryByText("Pending Hidden Story")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Top stories" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Top Engaging News" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next story" }));
    expect(screen.getByText("2 / 3")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Refresh stories" }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it("renders Box Office as a dedicated tab without Refresh stories, error banner, or story widgets", () => {
    renderWithQuery(
      <NewsTileFeed
        stories={[]}
        topic="box_office"
        isRefetching={false}
        onRefresh={vi.fn()}
        refreshNote=""
        error="Articles are unavailable right now."
        hasNextPage={true}
        isFetchingNextPage={false}
        onLoadMore={vi.fn()}
      />,
    );

    expect(screen.getByRole("region", { name: "India Box Office Chart" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Box Office Chart" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refresh stories" })).not.toBeInTheDocument();
    expect(screen.queryByText("Articles are unavailable right now.")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Top stories" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Top Engaging News" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more stories" })).not.toBeInTheDocument();
  });

  it("renders spotlight images with object-contain, advances every 4000ms, and pauses on hover", () => {
    vi.useFakeTimers();
    try {
      const stories = [
        makeAnnouncement("s1", "Spotlight One", { image_url: "https://example.com/1.jpg" }),
        makeAnnouncement("s2", "Spotlight Two", { image_url: "https://example.com/2.jpg" }),
        makeAnnouncement("s3", "Spotlight Three", { image_url: "https://example.com/3.jpg" }),
      ];

      renderWithQuery(<FeaturedCarousel stories={stories} />);

      const carousel = screen.getByRole("region", { name: "News spotlight" });
      const firstImg = screen.getByRole("img", { name: "Spotlight One" });
      expect(firstImg).toHaveClass("object-contain");
      expect(screen.getByText("1 / 3")).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(3999);
      });
      expect(screen.getByText("1 / 3")).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(screen.getByText("2 / 3")).toBeInTheDocument();
      expect(screen.getByRole("img", { name: "Spotlight Two" })).toHaveClass("object-contain");

      fireEvent.mouseEnter(carousel);
      act(() => {
        vi.advanceTimersByTime(8000);
      });
      expect(screen.getByText("2 / 3")).toBeInTheDocument();

      fireEvent.mouseLeave(carousel);
      act(() => {
        vi.advanceTimersByTime(4000);
      });
      expect(screen.getByText("3 / 3")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps Top Engaging News distinct from Top stories when duplicate_count is 0", () => {
    const stories = [
      makeAnnouncement("a1", "Top Story 1"),
      makeAnnouncement("a2", "Top Story 2"),
      makeAnnouncement("a3", "Top Story 3"),
      makeAnnouncement("a4", "Engaging Trailer Story", { media_kind: "trailer" }),
      makeAnnouncement("a5", "Engaging Featured Story", { featured: true }),
      makeAnnouncement("a6", "Engaging Covered Story", { duplicate_count: 4 }),
    ];

    renderWithQuery(
      <NewsTileFeed
        stories={stories}
        isRefetching={false}
        onRefresh={vi.fn()}
        refreshNote=""
        hasNextPage={false}
        isFetchingNextPage={false}
        onLoadMore={vi.fn()}
      />,
    );

    const topRegion = screen.getByRole("region", { name: "Top stories" });
    const engagingRegion = screen.getByRole("region", { name: "Top Engaging News" });

    expect(within(topRegion).getByText("Top Story 1")).toBeInTheDocument();
    expect(within(topRegion).getByText("Top Story 2")).toBeInTheDocument();
    expect(within(topRegion).getByText("Top Story 3")).toBeInTheDocument();

    expect(within(engagingRegion).getByText("Engaging Covered Story")).toBeInTheDocument();
    expect(within(engagingRegion).getByText("Engaging Trailer Story")).toBeInTheDocument();
    expect(within(engagingRegion).getByText("Engaging Featured Story")).toBeInTheDocument();
    expect(within(engagingRegion).queryByText("Top Story 1")).not.toBeInTheDocument();
  });
});

function ThemeHarness() {
  const { theme, setTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme-value">{theme}</span>
      <button type="button" onClick={() => setTheme("light")}>
        Light
      </button>
      <button type="button" onClick={() => setTheme("dark")}>
        Dark
      </button>
      <button type="button" onClick={() => setTheme("system")}>
        System
      </button>
    </div>
  );
}

describe("ThemeProvider", () => {
  it("switches between dark, light, and system modes", () => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    );

    expect(screen.getByTestId("theme-value")).toHaveTextContent("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Light" }));
    expect(screen.getByTestId("theme-value")).toHaveTextContent("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "System" }));
    expect(screen.getByTestId("theme-value")).toHaveTextContent("system");
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Dark" }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});
