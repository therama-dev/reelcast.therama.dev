import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getPoll, percent, pollImagePath, polls } from "@/lib/polls";

describe("Oscar shortlist polls", () => {
  it("has one poll for each of the 12 shortlist categories, with unique slugs", () => {
    expect(polls).toHaveLength(12);
    expect(new Set(polls.map((p) => p.slug)).size).toBe(12);
  });

  it("gives every option a unique, url-safe id within its poll", () => {
    for (const poll of polls) {
      const ids = poll.options.map((o) => o.id);
      expect(new Set(ids).size, poll.slug).toBe(ids.length);
      for (const id of ids) expect(id).toMatch(/^[a-z0-9-]{1,120}$/);
    }
  });

  it("matches the shortlist sizes the Academy announced", () => {
    const sizes = Object.fromEntries(polls.map((p) => [p.slug, p.options.length]));
    expect(sizes).toEqual({
      "animated-short-film": 15,
      casting: 10,
      cinematography: 20,
      "documentary-feature-film": 15,
      "documentary-short-film": 15,
      "international-feature-film": 15,
      "live-action-short-film": 15,
      "makeup-and-hairstyling": 10,
      "original-score": 20,
      "original-song": 15,
      sound: 10,
      "visual-effects": 10,
    });
  });

  it("has a share image for the index and every poll", () => {
    for (const slug of ["index", ...polls.map((p) => p.slug)]) {
      expect(existsSync(`public${pollImagePath(slug)}`), slug).toBe(true);
    }
  });

  it("looks polls up by slug and computes shares", () => {
    expect(getPoll("sound")?.category).toBe("Sound");
    expect(getPoll("best-picture")).toBeNull();
    expect(percent(1, 3)).toBe(33);
    expect(percent(0, 0)).toBe(0);
  });
});
