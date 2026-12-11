import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StatusSocialPanel } from "./StatusSocialPanel";

afterEach(() => vi.unstubAllGlobals());

it("filters media and FeaturePlus articles while preserving delivery outcomes", async () => {
  const createdAt = "2026-12-09T12:30:00Z";
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: true,
    json: async () => ({
      social: {
        windowDays: 30,
        configuredDestinations: ["reddit", "discord", "mastodon"],
        byDestination: [],
        hourlyByDay: [],
        recentDeliveries: [],
        articleMatrix: [
          {
            title: "Bouma official trailer", eventKey: "article:bouma", articleUrl: "/article/bouma",
            mediaKind: "trailer", createdAt, queuedAt: null, deliveries: {},
          },
          {
            title: "Find what’s playing in more cities", eventKey: "article:featureplus", articleUrl: "/article/featureplus",
            isFeaturePlus: true, mediaKind: null, createdAt, queuedAt: createdAt,
            deliveries: { reddit: { status: "sent", postUrl: "https://www.reddit.com/r/example/comments/1", lastError: null } },
          },
          {
            title: "Theatrical release story", eventKey: "article:release", articleUrl: "/article/release",
            mediaKind: null, createdAt, queuedAt: createdAt,
            deliveries: {
              bluesky: { status: "sent", postUrl: "https://bsky.app/profile/example/post/1", lastError: null },
              discord: { status: "sent", postUrl: "https://discord.com/channels/1/2/3", lastError: null },
              mastodon: { status: "sent", postUrl: "https://mastodon.social/@example/1", lastError: null },
            },
          },
        ],
      },
    }),
  })));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><StatusSocialPanel now={Date.parse(createdAt)} /></QueryClientProvider>);

  const mediaRow = await screen.findByRole("row", { name: /Bouma official trailer/ });
  expect(within(mediaRow).getByText("Not queued")).toBeInTheDocument();
  expect(within(mediaRow).getByRole("link")).toHaveAttribute("href", "/article/bouma");
  expect(screen.getByRole("link", { name: "View post on Bluesky" })).toBeInTheDocument();
  for (const platform of ["Discord", "Mastodon"]) {
    const header = screen.getByRole("columnheader", { name: platform });
    expect(header).toHaveAttribute("title", platform);
    expect(header.querySelector("svg")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: `View post on ${platform}` })).toBeInTheDocument();
  }

  fireEvent.click(screen.getByRole("button", { name: "Trailers, teasers & posters" }));
  expect(mediaRow).toBeInTheDocument();
  expect(screen.queryByText("Theatrical release story")).not.toBeInTheDocument();
  expect(screen.queryByText("Find what’s playing in more cities")).not.toBeInTheDocument();

  const featurePlusFilter = screen.getByRole("button", { name: "FeaturePlus articles" });
  fireEvent.click(featurePlusFilter);
  expect(featurePlusFilter).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("row", { name: /Find what’s playing in more cities/ })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "View post on Reddit" })).toBeInTheDocument();
  expect(mediaRow).not.toBeInTheDocument();
  expect(screen.queryByText("Theatrical release story")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "All articles" }));
  expect(screen.getByText("Theatrical release story")).toBeInTheDocument();
  expect(screen.queryByRole("columnheader", { name: "Reddit" })).not.toBeInTheDocument();
});
