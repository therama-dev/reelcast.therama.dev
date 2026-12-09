import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StatusSocialPanel } from "@/components/StatusSocialPanel";

afterEach(() => vi.unstubAllGlobals());

it("shows unqueued media separately from real delivery outcomes", async () => {
  const createdAt = "2026-12-09T12:30:00Z";
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: true,
    json: async () => ({
      social: {
        windowDays: 30,
        configuredDestinations: [],
        byDestination: [],
        hourlyByDay: [],
        recentDeliveries: [],
        articleMatrix: [
          {
            title: "Bouma official trailer", eventKey: "article:bouma", articleUrl: "/article/bouma",
            mediaKind: "trailer", createdAt, queuedAt: null, deliveries: {},
          },
          {
            title: "Theatrical release story", eventKey: "article:release", articleUrl: "/article/release",
            mediaKind: null, createdAt, queuedAt: createdAt,
            deliveries: { bluesky: { status: "sent", postUrl: "https://bsky.app/profile/example/post/1", lastError: null } },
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

  fireEvent.click(screen.getByRole("button", { name: "Trailers, teasers & posters" }));
  expect(mediaRow).toBeInTheDocument();
  expect(screen.queryByText("Theatrical release story")).not.toBeInTheDocument();
});
