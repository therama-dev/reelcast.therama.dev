import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AwardsBoard, mostNominated, seasonStats } from "@/components/AwardsBoard";
import { validateAwardsSearch } from "@/components/AwardsPage";
import { isFeaturedArticle, type Announcement, type AwardEvent } from "@/lib/movies.types";

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({
    children,
    to,
    params,
    ...rest
  }: {
    children: ReactNode;
    to: string;
    params?: unknown;
  }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

const event: AwardEvent = {
  slug: "golden-globes",
  name: "Golden Globes",
  edition: "84th Golden Globe Awards",
  stage: "nominations",
  stageDate: "2026-12-07",
  nominationsDate: "2026-12-07",
  ceremonyDate: "2027-01-10",
  source: { name: "Official list", url: "https://example.org/list" },
  categories: [
    { group: "film", name: "Director", nominees: [{ name: "Ana Director", work: "Lake Film" }] },
    {
      group: "film",
      name: "Picture",
      nominees: [{ name: "Lake Film" }, { name: "Hill Film", winner: true }],
    },
    { group: "tv", name: "Series", nominees: [{ name: "River Show" }] },
  ],
};

const story: Announcement = {
  id: "1",
  title: "Lake Film leads the field",
  source_url: "https://example.org/a",
  published_at: "2026-12-10T06:00:00.000Z",
  source_name: "Trade",
  publisher: "Trade",
  duplicate_count: 0,
  image_url: null,
  featured: false,
  featured_topics: [],
  award_tags: ["golden-globes"],
  ai: { status: "done", isOtt: false, category: "awards_event", summary: "Summary", titles: [] },
};

function board(props: Partial<Parameters<typeof AwardsBoard>[0]> = {}) {
  const handlers = { onSearch: vi.fn(), onRefresh: vi.fn(), onLoadMore: vi.fn() };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AwardsBoard
        name="Golden Globes"
        event={event}
        search={{}}
        articles={[story]}
        isLoading={false}
        isRefreshing={false}
        hasNextPage={false}
        isFetchingNextPage={false}
        today="2026-12-16"
        {...handlers}
        {...props}
      />
    </QueryClientProvider>,
  );
  return handlers;
}

describe("AwardsBoard", () => {
  it("puts nominations and tagged stories in two columns", () => {
    board();
    const nominations = screen.getByRole("region", { name: "Nominations" });
    expect(within(nominations).getByRole("region", { name: "Director" })).toBeInTheDocument();
    expect(within(nominations).getByText("Winner")).toBeInTheDocument();
    const articles = screen.getByRole("region", { name: "Articles" });
    expect(within(articles).getByText("Lake Film leads the field")).toBeInTheDocument();
    expect(within(articles).getByRole("link", { name: "Golden Globes" })).toHaveAttribute(
      "href",
      "/golden-globes",
    );
    expect(isFeaturedArticle(story)).toBe(false);
  });

  it("filters stories by a nominee and clears the filter", () => {
    const first = board();
    fireEvent.click(screen.getByRole("button", { name: /Ana Director/ }));
    expect(first.onSearch).toHaveBeenCalledWith({ title: "Lake Film" });
  });

  it("shows and removes the active nominee filter", () => {
    const { onSearch } = board({ search: { title: "Lake Film", group: "film" }, articles: [] });
    expect(screen.getByText("No stories name this title yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Clear/ }));
    expect(onSearch).toHaveBeenCalledWith({ group: "film" });
  });

  it("narrows by group and category", () => {
    const { onSearch } = board({ search: { group: "tv" } });
    expect(screen.queryByRole("region", { name: "Director" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Film" }));
    expect(onSearch).toHaveBeenCalledWith({ group: "film" });
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "Series" } });
    expect(onSearch).toHaveBeenCalledWith({ group: "tv", category: "Series" });
  });

  it("explains the shortlist stage before nominations", () => {
    board({
      event: {
        ...event,
        stage: "shortlists",
        stageDate: "2026-12-15",
        nominationsDate: "2027-01-21",
      },
    });
    expect(screen.getByRole("region", { name: "Shortlists" })).toHaveTextContent(
      "Thursday, 21 January 2027",
    );
    expect(screen.queryByRole("list", { name: "Most nominated" })).not.toBeInTheDocument();
  });

  it("reports load failures and loads more on request", () => {
    const { onLoadMore, onRefresh } = board({
      event: null,
      eventError: "Nominations failed.",
      articlesError: "Articles failed.",
      articles: [],
      hasNextPage: true,
    });
    expect(screen.getByText("Nominations failed.")).toBeInTheDocument();
    expect(screen.getByText("Articles failed.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Load more stories" }));
    fireEvent.click(screen.getByRole("button", { name: "Refresh stories" }));
    expect(onLoadMore).toHaveBeenCalled();
    expect(onRefresh).toHaveBeenCalled();
  });
});

describe("awards helpers", () => {
  it("counts down, then shows dates", () => {
    expect(seasonStats(event, "2026-12-16")).toEqual([
      { value: "7 Dec", label: "nominations out" },
      { value: "25", label: "days to the ceremony" },
    ]);
    expect(seasonStats(event, "2027-01-10")[1]).toEqual({ value: "Today", label: "ceremony" });
  });

  it("ranks works named more than once", () => {
    expect(mostNominated(event.categories)).toEqual([{ work: "Lake Film", count: 2 }]);
  });

  it("keeps only valid URL filters", () => {
    expect(validateAwardsSearch({ group: "radio", title: "  ", category: "Director" })).toEqual({
      category: "Director",
    });
  });
});
