import type { ReactNode } from "react";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PlatformPageView } from "@/components/seo/PlatformPageView";
import { TitlePageView } from "@/components/seo/TitlePageView";
import type { PlatformPage, TitlePage } from "@/lib/seo.types";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({
      children,
      to,
      ...rest
    }: {
      children: ReactNode;
      to: string;
      [key: string]: unknown;
    }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  };
});

const series: TitlePage = {
  mediaType: "tv",
  tmdbId: 9,
  title: "River Town",
  originalTitle: null,
  overview: "A town by a river.",
  tagline: null,
  releaseDate: "2026-11-01",
  endDate: null,
  status: "Returning Series",
  runtimeMin: 45,
  genres: ["Drama"],
  languages: ["Tamil"],
  certificate: null,
  posterUrl: null,
  backdropUrl: null,
  imdbId: null,
  trailerUrl: null,
  numberOfSeasons: 2,
  numberOfEpisodes: 16,
  cast: [{ tmdbId: 7, name: "Lead Actor", character: "Hero", profilePath: null }],
  crew: [{ tmdbId: 8, name: "The Maker", job: "Creator" }],
  ratings: null,
  theatrical: null,
  streaming: [
    {
      platformKey: "aha",
      platformSlug: "aha",
      platformName: "Aha",
      releaseDate: "2026-11-01",
      season: "Season 2",
      languages: ["Tamil"],
    },
    {
      platformKey: "other-thing",
      platformSlug: null,
      platformName: "Other",
      releaseDate: "2026-11-02",
      season: null,
      languages: [],
    },
  ],
  articles: [
    {
      id: "a1",
      title: "River Town renewed",
      publishedAt: "2026-12-01T00:00:00Z",
      imageUrl: null,
      sourceName: "Daily",
    },
  ],
  updatedAt: null,
};

describe("TitlePageView", () => {
  it("shows one h1, where to watch, and links to people, platforms and news", () => {
    render(<TitlePageView page={series} />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("River Town (2026)");
    expect(screen.getByText("2 seasons, 16 episodes")).toBeInTheDocument();
    const watch = screen.getByRole("heading", { name: "Where to watch River Town" }).parentElement!;
    expect(within(watch).getByRole("link", { name: "Aha" })).toHaveAttribute("href", "/ott/aha");
    expect(within(watch).getByText("Other")).not.toHaveAttribute("href");
    expect(screen.getByRole("link", { name: /Lead Actor/ })).toHaveAttribute(
      "href",
      "/actor/7-lead-actor",
    );
    expect(screen.getByRole("link", { name: "The Maker" })).toHaveAttribute(
      "href",
      "/actor/8-the-maker",
    );
    expect(screen.getByRole("link", { name: "River Town renewed" })).toHaveAttribute(
      "href",
      "/article/a1",
    );
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toHaveTextContent(
      "ReelcastOTT releasesRiver Town",
    );
  });

  it("says so when there is no date anywhere yet", () => {
    render(<TitlePageView page={{ ...series, streaming: [] }} />);
    expect(screen.getByText("No confirmed theatre or streaming date yet.")).toBeInTheDocument();
  });
});

describe("PlatformPageView", () => {
  const page: PlatformPage = {
    platform: {
      name: "Aha",
      slug: "aha",
      website: null,
      logoUrl: null,
      category: "regional",
      contentLanguages: [],
      status: "ACTIVE",
      indiaAvailable: true,
    },
    upcoming: [
      {
        mediaType: "movie",
        tmdbId: 5,
        title: "Next Film",
        season: null,
        releaseDate: "2099-01-01",
        languages: [],
        posterUrl: null,
      },
    ],
    recent: [
      {
        mediaType: "tv",
        tmdbId: null,
        title: "Unmatched Show",
        season: null,
        releaseDate: "2026-01-01",
        languages: [],
        posterUrl: null,
      },
    ],
    otherPlatforms: [{ slug: "zee5", name: "ZEE5" }],
  };

  it("links matched titles to their pages and lists other platforms", () => {
    render(<PlatformPageView page={page} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("New on Aha");
    expect(screen.getByRole("link", { name: /Next Film/ })).toHaveAttribute(
      "href",
      "/movie/5-next-film",
    );
    expect(screen.queryByRole("link", { name: /Unmatched Show/ })).toBeNull();
    expect(screen.getByRole("link", { name: "ZEE5" })).toHaveAttribute("href", "/ott/zee5");
  });
});
