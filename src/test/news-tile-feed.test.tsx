import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { filterTileStories, NewsTileFeed } from "@/components/NewsTileFeed";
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
  },
): Announcement {
  return {
    id,
    title,
    source_url: overrides?.source_url ?? `https://example.com/${id}`,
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
      category: "ott_announcement",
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
    expect(filterTileStories([doneOtt, doneTheatrical, pending], "ott").map((s) => s.id)).toEqual([
      "1",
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
    expect(filterTileStories([doneOtt, taggedTrailer, taggedCasting], "casting").map((s) => s.id)).toEqual([
      "5",
    ]);
  });

  it("plays official video cards inside Reelcast and removes the iframe on close", () => {
    const watchUrl = "https://www.youtube.com/watch?v=0PT0kKtYqvg";
    const trailer = makeAnnouncement("1", "Bouma | Official Trailer", {
      media_kind: "trailer",
      source_url: watchUrl,
    });
    renderWithQuery(
      <NewsTileFeed
        stories={[trailer]}
        topic="media"
        isRefetching={false}
        onRefresh={() => {}}
        refreshNote=""
        hasNextPage={false}
        isFetchingNextPage={false}
        onLoadMore={() => {}}
      />,
    );
    expect(screen.queryByRole("link", { name: /Bouma/ })).not.toBeInTheDocument();
    expect(screen.queryByTitle(trailer.title)).not.toBeInTheDocument();
    expect(screen.getByText("Summary text")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: /Bouma/ })[0]!);
    expect(screen.getByRole("dialog", { name: trailer.title })).toBeInTheDocument();
    const frame = screen.getByTitle(trailer.title);
    expect(frame).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/0PT0kKtYqvg?autoplay=1&playsinline=1");
    expect(frame.getAttribute("sandbox")).not.toMatch(/allow-top-navigation|allow-popups/);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByTitle(trailer.title)).not.toBeInTheDocument();
  });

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

    expect(screen.queryByText("Pending Hidden Story")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Top stories" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Top Engaging News" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next story" }));
    expect(screen.getByText("2 / 3")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Refresh stories" }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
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
