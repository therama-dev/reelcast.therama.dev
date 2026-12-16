import { afterEach, describe, expect, it, vi } from "vitest";
import {
  breadcrumbJsonLd,
  clip,
  compact,
  idSlug,
  isoDuration,
  jsonLdString,
  pageHead,
  parseIdSlug,
  personPath,
  slugify,
  titlePath,
  urlsetXml,
} from "@/lib/seo";
import {
  personFromActor,
  personHead,
  personJsonLd,
  platformHead,
  platformJsonLd,
  titleHead,
  titleJsonLd,
  titleSummary,
} from "@/lib/seo-pages";
import type { PersonPage, PlatformPage, TitlePage } from "@/lib/seo.types";
import { sitemapIndexResponse, sitemapResponse } from "@/lib/sitemap.server";

const film: TitlePage = {
  mediaType: "movie",
  tmdbId: 1084242,
  title: "Pushpa 2: The Rule",
  originalTitle: null,
  overview: "Pushpa returns </script><script>alert(1)</script> to rule.",
  tagline: null,
  releaseDate: "2024-12-05",
  endDate: null,
  status: "Released",
  runtimeMin: 200,
  genres: ["Action", "Drama"],
  languages: ["Telugu", "Hindi"],
  certificate: "UA",
  posterUrl: "https://image.example/p.jpg",
  backdropUrl: null,
  imdbId: "tt16539454",
  trailerUrl: null,
  numberOfSeasons: null,
  numberOfEpisodes: null,
  cast: [{ tmdbId: 108215, name: "Allu Arjun", character: "Pushpa", profilePath: null }],
  crew: [{ tmdbId: 1, name: "Sukumar", job: "Director" }],
  ratings: {
    imdbId: "tt16539454",
    imdb: 6.4,
    imdbVotes: 50000,
    metacritic: null,
    tomatometer: 80,
    popcornmeter: 90,
  },
  theatrical: { nowShowing: [{ slug: "hyderabad", name: "Hyderabad" }], comingSoon: null },
  streaming: [
    {
      platformKey: "netflix-india",
      platformSlug: "netflix-india",
      platformName: "Netflix India",
      releaseDate: "2025-01-30",
      season: null,
      languages: ["Telugu"],
    },
    {
      platformKey: "netflix-india",
      platformSlug: "netflix-india",
      platformName: "Netflix India",
      releaseDate: "2025-02-10",
      season: null,
      languages: ["Hindi"],
    },
  ],
  articles: [],
  updatedAt: null,
};

const person: PersonPage = {
  tmdbId: 108215,
  name: "Allu Arjun",
  biography: "An Indian actor.",
  birthday: "1982-04-08",
  deathday: null,
  placeOfBirth: "Chennai, India",
  knownForDepartment: "Acting",
  profilePath: "/aa.jpg",
  profileUrl: "https://image.tmdb.org/t/p/h632/aa.jpg",
  alsoKnownAs: ["Bunny", "అల్లు అర్జున్"],
  imdbId: "nm1625123",
  articleCount: 12,
  filmography: [
    {
      mediaType: "movie",
      tmdbId: 1084242,
      title: "Pushpa 2: The Rule",
      role: "cast",
      character: "Pushpa",
      job: null,
      releaseDate: "2024-12-05",
      posterUrl: null,
    },
  ],
  knownFor: [],
};

const platform: PlatformPage = {
  platform: {
    name: "Aha",
    slug: "aha",
    website: "https://www.aha.video/",
    logoUrl: null,
    category: "regional",
    contentLanguages: ["te"],
    status: "ACTIVE",
    indiaAvailable: true,
  },
  upcoming: [
    {
      mediaType: "movie",
      tmdbId: 5,
      title: "Next Film",
      season: null,
      releaseDate: "2099-01-01",
      languages: ["Telugu"],
      posterUrl: null,
    },
  ],
  recent: [
    {
      mediaType: "tv",
      tmdbId: null,
      title: "Unmatched Show",
      season: "Season 1",
      releaseDate: "2026-01-01",
      languages: [],
      posterUrl: null,
    },
  ],
  otherPlatforms: [],
};

describe("slugs and paths", () => {
  it("slugifies titles for URLs", () => {
    expect(slugify("Pushpa 2: The Rule")).toBe("pushpa-2-the-rule");
    expect(slugify("Amélie & Nino's Café")).toBe("amelie-and-ninos-cafe");
    expect(slugify("  ---  ")).toBe("");
    expect(slugify("x".repeat(200))).toHaveLength(80);
  });

  it("builds and parses id-slug segments", () => {
    expect(idSlug(27205, "Inception")).toBe("27205-inception");
    expect(idSlug(27205, "???")).toBe("27205");
    expect(parseIdSlug("27205-inception")).toBe(27205);
    expect(parseIdSlug("27205")).toBe(27205);
    expect(parseIdSlug("0-zero")).toBeNull();
    expect(parseIdSlug("inception-27205")).toBeNull();
    expect(parseIdSlug("27205abc")).toBeNull();
  });

  it("routes films to /movie, series to /series and people to /actor", () => {
    expect(titlePath("movie", 1, "A")).toBe("/movie/1-a");
    expect(titlePath("tv", 1, "A")).toBe("/series/1-a");
    expect(personPath(2, "B C")).toBe("/actor/2-b-c");
  });
});

describe("head and JSON-LD helpers", () => {
  it("never lets JSON-LD text close its script tag", () => {
    const out = jsonLdString({ text: "</script><script>alert(1)</script> " });
    expect(out).not.toContain("</script");
    expect(out).not.toContain(" ");
    expect(JSON.parse(out)).toEqual({ text: "</script><script>alert(1)</script> " });
  });

  it("drops empty values from structured data", () => {
    expect(compact({ a: null, b: "", c: [], d: { e: undefined, f: 1 }, g: [null, "x"] })).toEqual({
      d: { f: 1 },
      g: ["x"],
    });
  });

  it("formats durations and clips descriptions on a word boundary", () => {
    expect(isoDuration(142)).toBe("PT2H22M");
    expect(isoDuration(60)).toBe("PT1H");
    expect(isoDuration(null)).toBeUndefined();
    const clipped = clip("word ".repeat(60), 50);
    expect(clipped.length).toBeLessThanOrEqual(50);
    expect(clipped.endsWith("…")).toBe(true);
  });

  it("gives every page a canonical URL, social tags and a robots directive", () => {
    const head = pageHead({ title: "T", description: "D", path: "/movie/1-t" });
    expect(head.links).toEqual([
      { rel: "canonical", href: "https://reelcast.therama.dev/movie/1-t" },
    ]);
    expect(head.meta).toContainEqual({ title: "T | Reelcast" });
    expect(head.meta).toContainEqual({
      property: "og:url",
      content: "https://reelcast.therama.dev/movie/1-t",
    });
    expect(head.meta).toContainEqual({
      name: "robots",
      content: "index, follow, max-image-preview:large",
    });
    expect(
      pageHead({ title: "T", description: "D", path: "/", noindex: true }).meta,
    ).toContainEqual({
      name: "robots",
      content: "noindex, follow",
    });
  });

  it("builds breadcrumbs with absolute URLs", () => {
    expect(breadcrumbJsonLd([{ name: "Home", path: "/" }]).itemListElement[0]).toEqual({
      "@type": "ListItem",
      position: 1,
      name: "Home",
      item: "https://reelcast.therama.dev/",
    });
  });
});

describe("title pages", () => {
  it("marks a film up as a Movie with people linked to their pages and no third-party rating", () => {
    const ld = titleJsonLd(film);
    expect(ld["@type"]).toBe("Movie");
    expect(ld.url).toBe("https://reelcast.therama.dev/movie/1084242-pushpa-2-the-rule");
    expect(ld).toMatchObject({
      datePublished: "2024-12-05",
      duration: "PT3H20M",
      contentRating: "UA",
    });
    expect(ld.director).toEqual([
      { "@type": "Person", name: "Sukumar", url: "https://reelcast.therama.dev/actor/1-sukumar" },
    ]);
    expect(ld.actor[0]!.url).toBe("https://reelcast.therama.dev/actor/108215-allu-arjun");
    expect(ld.sameAs).toEqual(["https://www.imdb.com/title/tt16539454/"]);
    expect(JSON.stringify(ld)).not.toMatch(/aggregateRating|review/i);
  });

  it("marks a series up as a TVSeries with seasons", () => {
    const ld = titleJsonLd({
      ...film,
      mediaType: "tv",
      numberOfSeasons: 2,
      crew: [{ tmdbId: 9, name: "Maker", job: "Creator" }],
    });
    expect(ld["@type"]).toBe("TVSeries");
    expect(ld).toMatchObject({ startDate: "2024-12-05", numberOfSeasons: 2 });
    expect(ld.creator).toHaveLength(1);
  });

  it("summarises where to watch from the data, one line per platform", () => {
    const summary = titleSummary(film, "2025-01-01");
    expect(summary).toContain("Pushpa 2: The Rule (2024) is a Telugu and Hindi action drama film.");
    expect(summary).toContain("It streams on Netflix India from 30 Jan 2025.");
    expect(summary).toContain("Now showing in theatres in 1 city.");
    expect(summary).toContain("Starring Allu Arjun, directed by Sukumar.");
  });

  it("renders a complete, escaped head for a film", () => {
    const head = titleHead(film);
    expect(head.meta).toContainEqual({
      title: "Pushpa 2: The Rule (2024): Cast, Release Date & Where to Watch | Reelcast",
    });
    expect(head.scripts).toHaveLength(2);
    for (const s of head.scripts) expect(s.children).not.toContain("</script");
    const description = head.meta.find((m) => "name" in m && m.name === "description");
    expect((description as { content: string }).content.length).toBeLessThanOrEqual(160);
  });
});

describe("person and platform pages", () => {
  it("marks a person up with birth details, IMDb and Latin aliases only", () => {
    const ld = personJsonLd(person);
    expect(ld).toMatchObject({
      "@type": "Person",
      birthDate: "1982-04-08",
      jobTitle: "Actor",
      alternateName: ["Bunny"],
    });
    expect(ld.birthPlace).toEqual({ "@type": "Place", name: "Chennai, India" });
    expect(ld.sameAs).toEqual(["https://www.imdb.com/name/nm1625123/"]);
    expect(personHead(person).links[0]!.href).toBe(
      "https://reelcast.therama.dev/actor/108215-allu-arjun",
    );
  });

  it("falls back to the article tagging profile", () => {
    const p = personFromActor(
      {
        tmdbId: 3,
        name: "Someone",
        knownForDepartment: "Acting",
        popularity: 1,
        profilePath: "/s.jpg",
        biography: null,
        knownForTitles: ["Film"],
      },
      4,
    );
    expect(p).toMatchObject({
      name: "Someone",
      articleCount: 4,
      profileUrl: "https://image.tmdb.org/t/p/h632/s.jpg",
    });
    expect(p.knownFor).toEqual([{ mediaType: "movie", title: "Film", year: null }]);
  });

  it("lists only titles with their own page in a platform's ItemList", () => {
    const ld = platformJsonLd(platform);
    expect(ld.mainEntity.itemListElement).toEqual([
      {
        "@type": "ListItem",
        position: 1,
        url: "https://reelcast.therama.dev/movie/5-next-film",
        name: "Next Film",
      },
    ]);
    expect(platformHead(platform).meta).toContainEqual({
      name: "robots",
      content: "index, follow, max-image-preview:large",
    });
    expect(platformHead({ ...platform, upcoming: [], recent: [] }).meta).toContainEqual({
      name: "robots",
      content: "noindex, follow",
    });
  });
});

describe("sitemaps", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("escapes URLs and writes dates only", () => {
    const xml = urlsetXml([
      { loc: "https://x.test/a?b=1&c=2", lastmod: "2026-12-01T10:00:00.000Z" },
      { loc: "https://x.test/b", lastmod: "bad" },
    ]);
    expect(xml).toContain("<loc>https://x.test/a?b=1&amp;c=2</loc><lastmod>2026-12-01</lastmod>");
    expect(xml).toContain("<url><loc>https://x.test/b</loc></url>");
  });

  it("indexes every sitemap", async () => {
    const xml = await sitemapIndexResponse().text();
    for (const name of ["pages", "movies", "series", "people", "platforms", "articles"]) {
      expect(xml).toContain(`<loc>https://reelcast.therama.dev/sitemaps/${name}.xml</loc>`);
    }
  });

  it("builds title URLs from backend entries", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          data: [{ id: "27205", name: "Inception", lastmod: "2026-12-01T00:00:00Z" }],
        }),
      ),
    );
    const res = await sitemapResponse("movies.xml");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/xml");
    expect(await res.text()).toContain(
      "<loc>https://reelcast.therama.dev/movie/27205-inception</loc><lastmod>2026-12-01</lastmod>",
    );
  });

  it("is a 404 for unknown names and a 503 when the backend is down", async () => {
    expect((await sitemapResponse("nope.xml")).status).toBe(404);
    expect((await sitemapResponse("movies")).status).toBe(404);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("down", { status: 502 })),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await sitemapResponse("people.xml");
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toBe("600");
  });
});
