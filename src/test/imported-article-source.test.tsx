import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ImportedArticleSource } from "@/components/ImportedArticleSource";

it("links to the original publisher and displays its own publication date", () => {
  render(<ImportedArticleSource source={{
    url: "https://publisher.example/film/story", name: "Cinema Daily", publishedAt: "2026-12-08T12:00:00Z",
  }} />);
  expect(screen.getByRole("link", { name: /Read the source at Cinema Daily/ }))
    .toHaveAttribute("href", "https://publisher.example/film/story");
  expect(screen.getByText("8 Dec 2026")).toHaveAttribute("datetime", "2026-12-08T12:00:00Z");
});

it("keeps non-HTTP source links out of the article", () => {
  render(<ImportedArticleSource source={{ url: "javascript:alert(1)", name: "Bad URL", publishedAt: null }} />);
  expect(screen.queryByRole("link")).toBeNull();
});
