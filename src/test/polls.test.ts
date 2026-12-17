import { describe, expect, it } from "vitest";
import {
  BANNER_ENDS_AT,
  afterShown,
  readBannerCookie,
  shouldShowBanner,
} from "@/lib/awards-banner";
import {
  buildCatalog,
  countdown,
  isClosed,
  nextUnvoted,
  percent,
  pollCatalogData,
  pollImagePath,
  pollPath,
  shortCode,
  shortPath,
} from "@/lib/polls";
import fixture from "../../e2e/fixtures/poll-catalog.json";

// The awards, categories and nominees live in ott-ingest; this is a small copy of what its
// GET /api/v1/polls/awards returns, shared with the e2e stub.
const data = pollCatalogData.parse(fixture);
const catalog = buildCatalog(data);
const goldenGlobes = catalog.getAward("golden-globes")!;
const oscars = catalog.getAward("oscars")!;

describe("awards poll catalog", () => {
  it("reads ott-ingest's catalog and rejects anything that is not a TMDB image", () => {
    expect(catalog.awards.map((a) => a.id)).toEqual(["golden-globes", "oscars"]);
    expect(oscars.polls).toHaveLength(12);
    const broken = structuredClone(fixture) as typeof fixture;
    broken[1]!.sections[0]!.polls[0]!.options[0]!.image = "https://evil.example/x.jpg";
    expect(pollCatalogData.safeParse(broken).success).toBe(false);
    expect(pollCatalogData.safeParse([{ id: "oscars" }]).success).toBe(false);
  });

  it("keys every poll under its award so the store can sum one award", () => {
    expect(new Set(catalog.polls.map((p) => p.id)).size).toBe(catalog.polls.length);
    for (const poll of catalog.polls) {
      const award = catalog.getAward(poll.award)!;
      expect(poll.id).toBe(`${award.key}-${poll.slug}`);
      expect(award.polls).toContain(poll);
    }
  });

  it("finds polls by key, by award and slug, and by short code", () => {
    const sound = catalog.getAwardPoll("oscars", "sound")!;
    expect(sound.id).toBe("oscars99-sound");
    expect(catalog.getPoll("oscars99-sound")).toBe(sound);
    expect(catalog.getPoll("sound")).toBeNull();
    expect(catalog.getAwardPoll("oscars", "best-picture")).toBeNull();
    expect(catalog.getAward("emmys")).toBeNull();
    expect(catalog.getPollByCode(shortCode(sound.id))).toBe(sound);
    expect(catalog.getPollByCode("zzzzz")).toBeNull();
  });

  it("builds paths and share image names", () => {
    const sound = catalog.getAwardPoll("oscars", "sound")!;
    expect(pollPath(sound)).toBe("/polls/oscars/sound");
    expect(pollImagePath(sound.id)).toBe("/og/polls/oscars99-sound.jpg");
    expect(pollImagePath("golden-globes", "post")).toBe("/og/polls/golden-globes-post.jpg");
    expect(pollImagePath("index", "story")).toBe("/og/polls/index-story.jpg");
    expect(pollImagePath(sound.id, "link", {})).toBe("/og/polls/oscars99-sound-results.jpg");
    expect(pollImagePath(sound.id, "story", { version: 12 })).toBe(
      "/og/polls/oscars99-sound-results-story.jpg?v=12",
    );
  });

  it("gives every poll its own short link", () => {
    const codes = catalog.polls.map((p) => shortCode(p.id));
    expect(new Set(codes).size).toBe(catalog.polls.length);
    for (const code of codes) expect(code).toMatch(/^[0-9a-z]{5}$/);
    // The e2e test opens this short link.
    expect(shortCode("oscars99-animated-short-film")).toBe("1e00k");
    const sound = catalog.getAwardPoll("oscars", "sound")!;
    expect(shortPath(sound)).toBe(`/p/${shortCode(sound.id)}`);
  });

  it("links films, series and people to their pages, and leaves podcasts unlinked", () => {
    const apart = catalog.getAwardPoll("oscars", "animated-short-film")!.options[0]!;
    expect([apart.href, apart.image, apart.poster]).toEqual([
      "/movie/1796895-apart",
      "https://image.tmdb.org/t/p/w500/1ZCH2k9nu7JjUOO4lH7fSfCnyGt.jpg",
      "https://image.tmdb.org/t/p/w500/1ZCH2k9nu7JjUOO4lH7fSfCnyGt.jpg",
    ]);
    const actor = catalog.getAwardPoll("golden-globes", "best-female-actor-drama")!.options[0]!;
    expect(actor.person).toBe("Emily Blunt");
    expect(actor.href).toBe("/actor/5081-emily-blunt");
    // A person's card shows their photo; share images use their film's poster.
    expect(actor.image).not.toBe(actor.poster);
    const series = catalog.getAwardPoll("golden-globes", "best-tv-series-drama")!.options[0]!;
    expect([series.media, series.person]).toEqual(["tv", null]);
    expect(series.href).toBe("/series/288673-carrie");
    const podcast = catalog.getAwardPoll("golden-globes", "best-podcast")!.options[0]!;
    expect([podcast.media, podcast.href, podcast.image]).toEqual([null, null, null]);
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
