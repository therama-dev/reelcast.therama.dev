import { describe, expect, it } from "vitest";
import {
  BANNER_ENDS_AT,
  afterShown,
  readBannerCookie,
  shouldShowBanner,
} from "@/lib/awards-banner";
import { POLL_FILM_TMDB } from "@/lib/poll-films";
import {
  awards,
  countdown,
  getAward,
  getAwardPoll,
  getPoll,
  goldenGlobes,
  isClosed,
  nextUnvoted,
  oscars,
  percent,
  pollImagePath,
  pollPath,
  polls,
} from "@/lib/polls";

describe("awards polls", () => {
  it("has 28 Golden Globes and 12 Oscar shortlist categories with unique store keys", () => {
    expect(goldenGlobes.polls).toHaveLength(28);
    expect(goldenGlobes.sections.map((s) => [s.name, s.polls.length])).toEqual([
      ["Film", 15],
      ["Television", 12],
      ["Podcast", 1],
    ]);
    expect(oscars.polls).toHaveLength(12);
    expect(new Set(polls.map((p) => p.id)).size).toBe(polls.length);
    for (const award of awards)
      expect(new Set(award.polls.map((p) => p.slug)).size).toBe(award.polls.length);
  });

  it("keys every poll under its award so the store can sum one award", () => {
    for (const poll of polls) {
      const award = getAward(poll.award)!;
      expect(poll.id).toBe(`${award.key}-${poll.slug}`);
      expect(poll.id).toMatch(/^[a-z0-9-]{1,80}$/);
    }
  });

  it("gives every option a unique, url-safe id within its poll", () => {
    for (const poll of polls) {
      const ids = poll.options.map((o) => o.id);
      expect(new Set(ids).size, poll.id).toBe(ids.length);
      expect(ids.length, poll.id).toBeGreaterThanOrEqual(4);
      for (const id of ids) expect(id).toMatch(/^[a-z0-9-]{1,120}$/);
    }
  });

  it("matches the shortlist sizes the Academy announced", () => {
    const sizes = Object.fromEntries(oscars.polls.map((p) => [p.slug, p.options.length]));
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

  it("links a nominee's film for posters, using the song's film for songs", () => {
    const director = getAwardPoll("golden-globes", "best-director")!;
    expect(director.options.find((o) => o.label === "Christopher Nolan")?.film).toBe("The Odyssey");
    const song = getAwardPoll("golden-globes", "best-original-song")!;
    expect(song.options.find((o) => o.label === "When I'm Home")?.film).toBe("The Odyssey");
    const drama = getAwardPoll("golden-globes", "best-motion-picture-drama")!;
    expect(drama.options.find((o) => o.label === "The Odyssey")?.tmdbId).toBe(1368337);
  });

  it("uses every TMDB mapping", () => {
    const films = new Set(polls.flatMap((p) => p.options.map((o) => o.film)));
    for (const film of Object.keys(POLL_FILM_TMDB)) expect(films.has(film), film).toBe(true);
  });

  it("builds paths and share image names", () => {
    const sound = getAwardPoll("oscars", "sound")!;
    expect(sound.id).toBe("oscars99-sound");
    expect(pollPath(sound)).toBe("/polls/oscars/sound");
    expect(getPoll("oscars99-sound")).toBe(sound);
    expect(getPoll("sound")).toBeNull();
    expect(getAwardPoll("oscars", "best-picture")).toBeNull();
    expect(pollImagePath(sound.id)).toBe("/og/polls/oscars99-sound.jpg");
    expect(pollImagePath("golden-globes", "post")).toBe("/og/polls/golden-globes-post.jpg");
    expect(pollImagePath("index", "story")).toBe("/og/polls/index-story.jpg");
  });

  it("closes each award at its own time and counts the days left", () => {
    const before = Date.parse("2027-01-08T12:00:00Z");
    expect(isClosed(goldenGlobes, before)).toBe(false);
    expect(isClosed(goldenGlobes, Date.parse("2027-01-11T01:00:00Z"))).toBe(true);
    expect(isClosed(oscars, Date.parse("2027-01-15T00:00:00Z"))).toBe(false);
    expect(countdown(goldenGlobes, before)).toBe("3 days to go");
    expect(countdown(goldenGlobes, Date.parse("2027-01-10T12:00:00Z"))).toBe("Closes tomorrow");
    expect(countdown(goldenGlobes, Date.parse("2027-02-01T00:00:00Z"))).toBe("Voting closed");
  });

  it("finds the next category still to vote in, wrapping round", () => {
    const [first, second, third] = oscars.polls;
    expect(nextUnvoted(oscars, first!.id, {})).toBe(second);
    expect(nextUnvoted(oscars, first!.id, { [second!.id]: "x" })).toBe(third);
    const all = Object.fromEntries(oscars.polls.map((p) => [p.id, "x"]));
    expect(nextUnvoted(oscars, first!.id, all)).toBeNull();
    const last = oscars.polls.at(-1)!;
    expect(nextUnvoted(oscars, last.id, { [first!.id]: "x" })).toBe(second);
  });

  it("computes shares", () => {
    expect(percent(1, 3)).toBe(33);
    expect(percent(0, 0)).toBe(0);
  });
});

describe("awards banner show limit", () => {
  const now = Date.parse("2026-12-20T10:00:00Z");

  it("shows twice at most, never after a choice, and never after the Oscar nominations", () => {
    expect(shouldShowBanner(undefined, now)).toBe(true);
    expect(shouldShowBanner("1", now)).toBe(true);
    expect(shouldShowBanner("2", now)).toBe(false);
    expect(shouldShowBanner("x", now)).toBe(false);
    expect(shouldShowBanner("junk", now)).toBe(true);
    expect(shouldShowBanner(undefined, BANNER_ENDS_AT)).toBe(false);
  });

  it("counts showings up to the limit", () => {
    expect(afterShown(undefined)).toBe("1");
    expect(afterShown("1")).toBe("2");
    expect(afterShown("2")).toBe("2");
  });

  it("reads its cookie among others", () => {
    expect(readBannerCookie("a=1; rc_awards_banner=2; b=3")).toBe("2");
    expect(readBannerCookie("a=1")).toBeUndefined();
  });
});
