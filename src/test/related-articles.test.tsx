import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ArticleMedia, RelatedArticles } from "@/routes/article.$id";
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
      const href = params?.id ? to.replace("$id", params.id) : to;
      return (
        <a href={href} {...rest}>
          {children}
        </a>
      );
    },
  };
});

const sampleRelated: Announcement = {
  id: "33333333-3333-4333-8333-333333333333",
  title: "Example Film trailer drops ahead of Netflix premiere",
  source_url: "https://publisher.example/related",
  published_at: "2026-12-01T07:00:00.000Z",
  source_name: "Example News",
  publisher: "Example Publisher",
  duplicate_count: 0,
  image_url: null,
  ai: {
    status: "done",
    isOtt: true,
    category: "trailer_teaser",
    summary: "Trailer released for Example Film.",
    titles: [
      {
        title: "Example Film",
        kind: "movie",
        platform: { slug: "netflix-india", name: "Netflix" },
        platformText: "Netflix",
        releaseDate: "2026-12-05",
        dateText: null,
        languages: ["Telugu"],
      },
    ],
  },
};

describe("RelatedArticles", () => {
  it("renders related articles when available", () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    queryClient.setQueryData(["announcement-related", "11111111-1111-4111-8111-111111111111", 6], {
      data: [sampleRelated],
    });

    render(
      <QueryClientProvider client={queryClient}>
        <RelatedArticles articleId="11111111-1111-4111-8111-111111111111" />
      </QueryClientProvider>,
    );

    expect(screen.getByRole("heading", { name: /related articles/i })).toBeInTheDocument();
    const link = screen.getByRole("link", { name: sampleRelated.title });
    expect(link).toHaveAttribute("href", `/article/${sampleRelated.id}`);
  });

  it("renders nothing when there are no related articles", () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    queryClient.setQueryData(["announcement-related", "22222222-2222-4222-8222-222222222222", 6], {
      data: [],
    });

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <RelatedArticles articleId="22222222-2222-4222-8222-222222222222" />
      </QueryClientProvider>,
    );

    expect(container).toBeEmptyDOMElement();
  });
});

describe("Article media", () => {
  it("loads the iframe in place after the user plays the video", () => {
    const video: Announcement = { ...sampleRelated, media_kind: "trailer" };
    const embedUrl = "https://www.youtube-nocookie.com/embed/0PT0kKtYqvg?autoplay=1&playsinline=1";
    render(<ArticleMedia article={video} embedUrl={embedUrl} />);

    expect(screen.queryByTitle(video.title)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: `Play ${video.title}` }));
    expect(screen.getByTitle(video.title)).toHaveAttribute("src", embedUrl);
  });

  it("shows the full poster artwork on the article page", () => {
    const poster: Announcement = {
      ...sampleRelated,
      media_kind: "poster",
      image_url: "https://publisher.example/poster.jpg",
    };
    render(<ArticleMedia article={poster} embedUrl={null} />);

    expect(screen.getByRole("img", { name: poster.title })).toHaveClass("object-contain");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
