import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render as baseRender, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ArticleBody, parseArticleBody } from "@/components/ArticleBody";
import { ArticleGallery } from "@/components/ArticleGallery";
import { TileCard } from "@/components/NewsTileFeed";
import { SiteHeader } from "@/components/SiteHeader";
import type { Announcement, EditorialMedia } from "@/lib/movies.types";
import { originalKindOf, validateOriginalsSearch } from "@/routes/originals";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({
      children,
      params,
      to,
      activeProps: _a,
      activeOptions: _o,
      ...rest
    }: {
      children: ReactNode;
      params?: Record<string, string>;
      to: string;
      [key: string]: unknown;
    }) => (
      <a href={params?.["id"] ? to.replace("$id", params["id"]) : to} {...rest}>
        {children}
      </a>
    ),
  };
});
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);
const render = (ui: React.ReactElement) => baseRender(ui, { wrapper });

vi.mock("@/components/ThemeToggle", () => ({ ThemeToggle: () => null }));

const article = (over: Partial<Announcement> = {}): Announcement => ({
  id: "a1",
  title: "This week on OTT in Telugu",
  source_url: "https://reelcast.therama.dev/article/a1",
  published_at: "2026-12-14T06:00:00.000Z",
  source_name: "Reelcast Editorial",
  publisher: "Reelcast",
  duplicate_count: 0,
  image_url: "https://img.example/a1.jpg",
  ai: { status: "done", isOtt: true, category: null, tag: "ott", summary: "s", titles: [] },
  ...over,
});

describe("Original badge", () => {
  it("sits on the image of an Original and nowhere else", () => {
    const { container, rerender } = render(<TileCard item={article({ original: true })} />);
    const badge = screen.getByTestId("original-badge");
    expect(badge).toHaveTextContent("ReelCast Original");
    expect(badge.className).toMatch(/\babsolute\b/);
    expect(badge.className).toMatch(/\bleft-2\b/);
    expect(badge.className).toMatch(/\btop-2\b/);
    // The badge shares the image's frame (the h-44 box), not the text below it.
    expect(badge.parentElement?.className).toMatch(/\bh-44\b/);
    rerender(<TileCard item={article({ original: false })} />);
    expect(screen.queryByTestId("original-badge")).toBeNull();
    rerender(<TileCard item={article()} />);
    expect(container.querySelector("[data-testid='original-badge']")).toBeNull();
  });

  it("never uses the internal name for Originals", () => {
    render(<TileCard item={article({ original: true })} />);
    expect(document.body.textContent).not.toMatch(/featureplus/i);
  });
});

describe("site header", () => {
  it("links to Originals next to Articles", () => {
    render(<SiteHeader />);
    const links = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(links.indexOf("/originals")).toBe(links.lastIndexOf("/") + 1);
    expect(screen.getByRole("link", { name: "Originals" })).toHaveAttribute("href", "/originals");
  });
});

describe("article body", () => {
  it("turns ## and ### lines into headings, - lines into lists and the rest into paragraphs", () => {
    expect(
      parseArticleBody(
        "Intro line\n\n## If you pick one\n\nWatch this.\n\n### Netflix\n- One\n- Two\nAfter",
      ),
    ).toEqual([
      { kind: "p", text: "Intro line" },
      { kind: "h2", text: "If you pick one" },
      { kind: "p", text: "Watch this." },
      { kind: "h3", text: "Netflix" },
      { kind: "ul", items: ["One", "Two"] },
      { kind: "p", text: "After" },
    ]);
  });

  it("renders headings as headings and keeps plain bodies as before", () => {
    render(<ArticleBody body={"## Friday\n\nTwo **new** films.\n\n# Not a heading"} />);
    expect(screen.getByRole("heading", { level: 2, name: "Friday" })).toBeInTheDocument();
    expect(screen.getByText("new").tagName).toBe("STRONG");
    expect(screen.getByText("# Not a heading").tagName).toBe("P");
  });

  it("never renders markup or links from the body", () => {
    const { container } = render(
      <ArticleBody
        body={
          '<img src=x onerror="alert(1)">\n\n## <script>alert(1)</script>\n\n[click](javascript:alert(1)) <a href="https://evil.test">x</a>'
        }
      />,
    );
    expect(container.querySelector("img, script, a, iframe")).toBeNull();
    expect(container.textContent).toContain("<script>alert(1)</script>");
    expect(container.textContent).toContain("[click](javascript:alert(1))");
  });
});

describe("image carousel", () => {
  const media: EditorialMedia[] = [1, 2, 3].map((n) => ({
    url: `https://img.example/${n}.webp`,
    alt: `Image ${n}`,
    width: 1600,
    height: 900,
    credit: n === 2 ? "Studio" : null,
    cover: n === 1,
  }));

  it("moves with arrows, dots and the keyboard, and wraps around", () => {
    render(<ArticleGallery media={media} title="Story" original />);
    expect(screen.getByRole("img")).toHaveAttribute("alt", "Image 1");
    expect(screen.getByTestId("original-badge")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next image" }));
    expect(screen.getByRole("img")).toHaveAttribute("alt", "Image 2");
    expect(screen.getByText("Image: Studio")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show image 3" }));
    expect(screen.getByRole("img")).toHaveAttribute("alt", "Image 3");
    fireEvent.click(screen.getByRole("button", { name: "Next image" }));
    expect(screen.getByRole("img")).toHaveAttribute("alt", "Image 1");
    const frame = screen.getByRole("img").parentElement!;
    fireEvent.keyDown(frame, { key: "ArrowLeft" });
    expect(screen.getByRole("img")).toHaveAttribute("alt", "Image 3");
  });

  it("swipes on touch screens but ignores small drags", () => {
    render(<ArticleGallery media={media} title="Story" />);
    const frame = screen.getByRole("img").parentElement!;
    fireEvent.touchStart(frame, { touches: [{ clientX: 300 }] });
    fireEvent.touchEnd(frame, { changedTouches: [{ clientX: 200 }] });
    expect(screen.getByRole("img")).toHaveAttribute("alt", "Image 2");
    fireEvent.touchStart(frame, { touches: [{ clientX: 300 }] });
    fireEvent.touchEnd(frame, { changedTouches: [{ clientX: 290 }] });
    expect(screen.getByRole("img")).toHaveAttribute("alt", "Image 2");
  });

  it("shows a single image without controls", () => {
    const { container } = render(<ArticleGallery media={media.slice(0, 1)} title="Story" />);
    expect(within(container).queryByRole("button")).toBeNull();
  });
});

describe("Originals page filters", () => {
  it("keeps only known kinds in the URL", () => {
    expect(validateOriginalsSearch({ kind: "ott" })).toEqual({ kind: "ott" });
    expect(validateOriginalsSearch({ kind: "box_office" })).toEqual({ kind: "box_office" });
    expect(validateOriginalsSearch({ kind: "all" })).toEqual({});
    expect(validateOriginalsSearch({ kind: "<x>" })).toEqual({});
  });

  it("puts each Original on one shelf", () => {
    expect(originalKindOf(article({ editorial_sections: ["featured", "box_office"] }))).toBe(
      "box_office",
    );
    expect(originalKindOf(article())).toBe("ott");
    expect(
      originalKindOf(article({ ai: { ...article().ai, isOtt: false, tag: "theatrical" } })),
    ).toBe("theatrical");
    expect(
      originalKindOf(article({ ai: { ...article().ai, isOtt: false, tag: null } })),
    ).toBeNull();
  });
});
