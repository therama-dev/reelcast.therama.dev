import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NewsCard } from "@/components/NewsCard";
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
      if (params?.["tmdbId"]) href = href.replace("$tmdbId", params["tmdbId"]);
      return (
        <a href={href} {...rest}>
          {children}
        </a>
      );
    },
  };
});

const itemWithActors: Announcement = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Leo streams on Netflix",
  source_url: "https://publisher.example/leo",
  published_at: "2026-12-01T08:00:00.000Z",
  source_name: "Example News",
  publisher: "Example Publisher",
  duplicate_count: 0,
  image_url: null,
  ai: {
    status: "done",
    isOtt: true,
    category: "ott_release_date",
    summary: "Leo arrives on Netflix.",
    titles: [],
    actors: [
      { tmdbId: 739922, name: "Vijay", mentionName: "Thalapathy Vijay", profilePath: null, confidence: 0.9 },
      { tmdbId: 1123766, name: "Trisha Krishnan", mentionName: "Trisha", profilePath: "/trisha.jpg", confidence: 0.88 },
      { tmdbId: 3, name: "Sanjay Dutt", mentionName: "Sanjay Dutt", profilePath: null, confidence: 0.85 },
      { tmdbId: 4, name: "Arjun Sarja", mentionName: "Arjun", profilePath: null, confidence: 0.82 },
      { tmdbId: 5, name: "Gautham Menon", mentionName: "GVM", profilePath: null, confidence: 0.8 },
    ],
  },
};

describe("NewsCard actor chips", () => {
  it("renders up to 4 clickable actor chips linking to /actor/$tmdbId and +N overflow", () => {
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <NewsCard item={itemWithActors} />
      </QueryClientProvider>,
    );

    const vijayLink = screen.getByRole("link", { name: /Vijay/i });
    expect(vijayLink).toHaveAttribute("href", "/actor/739922-vijay");

    const trishaLink = screen.getByRole("link", { name: /Trisha Krishnan/i });
    expect(trishaLink).toHaveAttribute("href", "/actor/1123766-trisha-krishnan");

    expect(screen.queryByRole("link", { name: /Gautham Menon/i })).toBeNull();
    expect(screen.getByText("+1")).toBeInTheDocument();
  });
});
