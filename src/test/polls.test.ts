import { describe, expect, it } from "vitest";
import { POLL_FILM_TMDB } from "@/lib/poll-films";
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

  it("names a generated share image in each format", () => {
    expect(pollImagePath("sound")).toBe("/og/polls/sound.jpg");
    expect(pollImagePath("sound", "post")).toBe("/og/polls/sound-post.jpg");
    expect(pollImagePath("index", "story")).toBe("/og/polls/index-story.jpg");
  });

  it("uses every TMDB mapping and links mapped films to their posters", () => {
    const films = new Set(polls.flatMap((p) => p.options.map((o) => o.film)));
    for (const film of Object.keys(POLL_FILM_TMDB)) expect(films.has(film), film).toBe(true);
    const odyssey = polls.flatMap((p) => p.options).find((o) => o.film === "The Odyssey");
    expect(odyssey?.tmdbId).toBe(1368337);
  });

  it("looks polls up by slug and computes shares", () => {
    expect(getPoll("sound")?.category).toBe("Sound");
    expect(getPoll("best-picture")).toBeNull();
    expect(percent(1, 3)).toBe(33);
    expect(percent(0, 0)).toBe(0);
  });
});
