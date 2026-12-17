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
  getPollByCode,
  goldenGlobes,
  isClosed,
  nextUnvoted,
  oscars,
  percent,
  pollImagePath,
  pollPath,
  polls,
  shortCode,
  shortPath,
  tmdbMatch,
} from "@/lib/polls";
import { TMDB_MAP } from "@/lib/awards/tmdb";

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

  it("gives every poll its own short link", () => {
    const codes = polls.map((p) => shortCode(p.id));
    expect(new Set(codes).size).toBe(polls.length);
    for (const code of codes) expect(code).toMatch(/^[0-9a-z]{5}$/);
    const director = getAwardPoll("golden-globes", "best-director")!;
    expect(shortPath(director)).toBe(`/p/${shortCode(director.id)}`);
    expect(getPollByCode(shortCode(director.id))).toBe(director);
    expect(getPollByCode("zzzzz")).toBeNull();
    expect(pollImagePath(director.id, "link", {})).toBe("/og/polls/gg84-best-director-results.jpg");
    expect(pollImagePath(director.id, "story", { version: 12 })).toBe(
      "/og/polls/gg84-best-director-results-story.jpg?v=12",
    );
  });

  it("knows which options are films, series and people", () => {
    const actor = getAwardPoll("golden-globes", "best-male-actor-tv-drama")!.options[0]!;
    expect([actor.person, actor.film, actor.media]).toEqual([
      "Sterling K. Brown",
      "Paradise",
      "tv",
    ]);
    const director = getAwardPoll("golden-globes", "best-director")!.options;
    expect(director.find((o) => o.label.includes(","))?.person).toBeNull();
    const song = getAwardPoll("golden-globes", "best-original-song")!.options[0]!;
    expect([song.person, song.media]).toEqual([null, "movie"]);
    const standUp = getAwardPoll("golden-globes", "best-stand-up-comedy-on-tv")!.options[0]!;
    expect([standUp.person, standUp.film, standUp.media]).toEqual([
      "Jamie Foxx",
      "Take Care of Yourself",
      "movie",
    ]);
    const podcast = getAwardPoll("golden-globes", "best-podcast")!.options[0]!;
    expect([podcast.media, podcast.person, podcast.href]).toEqual([null, null, null]);
    const series = getAwardPoll("golden-globes", "best-tv-series-drama")!.options[0]!;
    expect([series.media, series.person]).toEqual(["tv", null]);
  });

  it("points mapped nominees at their pages and posters", () => {
    const odyssey = getAwardPoll("golden-globes", "best-motion-picture-drama")!.options.find(
      (o) => o.label === "The Odyssey",
    )!;
    expect(odyssey.href).toBe("/movie/1368337-the-odyssey");
    // Every entry in the generated map belongs to a nominee, and its image comes through.
    const names = {
      movie: new Set(
        polls.flatMap((p) => p.options.filter((o) => o.media === "movie").map((o) => o.film)),
      ),
      tv: new Set(
        polls.flatMap((p) => p.options.filter((o) => o.media === "tv").map((o) => o.film)),
      ),
      person: new Set(polls.flatMap((p) => p.options.flatMap((o) => (o.person ? [o.person] : [])))),
    };
    for (const kind of ["movie", "tv", "person"] as const)
      for (const name of Object.keys(TMDB_MAP[kind])) {
        expect(names[kind].has(name), `${kind}: ${name}`).toBe(true);
        expect(tmdbMatch(kind, name)?.id).toBe(TMDB_MAP[kind][name]!.id);
      }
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

describe("TMDB pins", () => {
  it("pins the Love Story series and reuses its mapped poster", async () => {
    const { tmdbMatch } = await import("@/lib/polls");
    const match = tmdbMatch("tv", "Love Story: John F. Kennedy Jr. & Carolyn Bessette");
    expect(match?.id).toBe(131142);
    expect(match?.path).toBeTruthy();
    expect(tmdbMatch("movie", "Joy in the Trenches")?.id).toBe(1666433);
  });
});
