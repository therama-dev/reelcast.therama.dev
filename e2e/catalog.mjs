import { createServer } from "node:http";
const releases = ["movie", "tv"].map((mediaType, i) => ({
  id: String(i),
  title: i ? "Lake Series" : "Mountain Film",
  mediaType,
  releaseDate: "2025-05-02",
  languages: ["te"],
  platformKey: i ? "stream" : "cinema",
  platformName: i ? "Stream" : "Cinema",
  tmdbId: i ? null : 101,
  tmdbTitle: i ? null : "Mountain Film",
  tmdbMatchStatus: i ? "not_found" : "matched",
  sources: [
    { url: "https://example.org/story", source: "Daily", evidence: "Confirmed for 2 May." },
  ],
  ratings: {
    imdbId: "tt1234567",
    imdb: 8.1,
    imdbVotes: 1250,
    tomatometer: 91,
    popcornmeter: 88,
    metacritic: null,
  },
  posterUrl: null,
  backdropUrl: null,
  needsReview: false,
}));
const awardEvent = (slug) => ({
  slug,
  name: slug === "oscars" ? "Oscars" : "Golden Globes",
  edition: "Fixture Awards",
  stage: slug === "oscars" ? "shortlists" : "nominations",
  stageDate: "2026-12-07",
  nominationsDate: slug === "oscars" ? "2099-01-21" : "2026-12-07",
  ceremonyDate: "2099-03-14",
  source: { name: "Official list", url: "https://example.org/list" },
  categories: [
    {
      group: "film",
      name: "Picture",
      nominees: [{ name: "Mountain Film" }, { name: "Valley Film" }],
    },
    { group: "tv", name: "Series", nominees: [{ name: "Lake Series" }] },
  ],
});
const awardStories = (topic) =>
  Array.from({ length: 21 }, (_, i) => ({
    id: topic + "-" + i,
    title: i ? "Awards story " + i : "Mountain Film leads the race",
    source_url: "https://example.org/story-" + i,
    published_at: "2026-12-10T06:00:00.000Z",
    source_name: "Daily",
    publisher: "Daily",
    duplicate_count: 0,
    image_url: null,
    featured: false,
    featured_topics: [],
    award_tags: [topic],
    ai: { status: "done", isOtt: false, category: "awards_event", summary: null, titles: [] },
  }));
// SEO pages: one film, one person, one platform; every other id is a 404 like the real API.
const titlePage = {
  mediaType: "movie",
  tmdbId: 101,
  title: "Mountain Film",
  originalTitle: null,
  overview: "A climber returns to the mountain.",
  tagline: null,
  releaseDate: "2025-04-11",
  endDate: null,
  status: "Released",
  runtimeMin: 142,
  genres: ["Drama"],
  languages: ["Telugu"],
  certificate: "UA",
  posterUrl: null,
  backdropUrl: null,
  imdbId: "tt1234567",
  trailerUrl: null,
  numberOfSeasons: null,
  numberOfEpisodes: null,
  cast: [{ tmdbId: 201, name: "Asha Rao", character: "Climber", profilePath: null }],
  crew: [{ tmdbId: 202, name: "Ravi Kumar", job: "Director" }],
  ratings: releases[0].ratings,
  theatrical: { nowShowing: [{ slug: "hyderabad", name: "Hyderabad" }], comingSoon: null },
  streaming: [
    {
      platformKey: "aha",
      platformSlug: "aha",
      platformName: "Aha",
      releaseDate: "2025-05-02",
      season: null,
      languages: ["Telugu"],
    },
  ],
  articles: [],
  updatedAt: "2026-12-01T00:00:00.000Z",
};
const personPage = {
  tmdbId: 201,
  name: "Asha Rao",
  biography: "An actor from Hyderabad.",
  birthday: "1990-03-04",
  deathday: null,
  placeOfBirth: "Hyderabad, India",
  knownForDepartment: "Acting",
  profilePath: null,
  profileUrl: null,
  alsoKnownAs: [],
  imdbId: null,
  articleCount: 0,
  filmography: [
    {
      mediaType: "movie",
      tmdbId: 101,
      title: "Mountain Film",
      role: "cast",
      character: "Climber",
      job: null,
      releaseDate: "2025-04-11",
      posterUrl: null,
    },
  ],
  knownFor: [],
};
const platformPage = {
  platform: {
    name: "Aha",
    slug: "aha",
    website: null,
    logoUrl: null,
    category: "regional",
    contentLanguages: ["te"],
    status: "ACTIVE",
    indiaAvailable: true,
  },
  upcoming: [],
  recent: [
    {
      mediaType: "movie",
      tmdbId: 101,
      title: "Mountain Film",
      season: null,
      releaseDate: "2025-05-02",
      languages: ["Telugu"],
      posterUrl: null,
    },
  ],
  otherPlatforms: [],
};
const sitemaps = {
  movies: [{ id: "101", name: "Mountain Film", lastmod: "2026-12-01T00:00:00.000Z" }],
  series: [],
  people: [{ id: "201", name: "Asha Rao", lastmod: null }],
  platforms: [{ id: "aha", name: "Aha", lastmod: null }],
};
const notFound = (res) => {
  res.statusCode = 404;
  res.end(JSON.stringify({ error: "Not found" }));
};
createServer((req, res) => {
  res.setHeader("Content-Type", "application/json");
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname;
  if (path === "/api/v1/titles/movie/101") return res.end(JSON.stringify({ data: titlePage }));
  if (path.startsWith("/api/v1/titles/")) return notFound(res);
  if (path === "/api/v1/people/201") return res.end(JSON.stringify({ data: personPage }));
  if (path.startsWith("/api/v1/people/")) return notFound(res);
  if (/^\/(api\/v1|ott)\/actors\/\d+\/announcements$/.test(path)) return notFound(res);
  if (path === "/api/v1/ott-platforms/aha/titles")
    return res.end(JSON.stringify({ data: platformPage }));
  if (/^\/api\/v1\/ott-platforms\/[^/]+\/titles$/.test(path)) return notFound(res);
  const sitemap = path.match(/^\/api\/v1\/seo\/sitemap\/(\w+)$/);
  if (sitemap)
    return sitemaps[sitemap[1]]
      ? res.end(JSON.stringify({ data: sitemaps[sitemap[1]] }))
      : notFound(res);
  const award = path.match(/^\/api\/v1\/awards\/(oscars|golden-globes)$/);
  if (award) return res.end(JSON.stringify({ data: awardEvent(award[1]) }));
  const topic = url.searchParams.get("topic");
  if (path === "/ott/announcements" && topic) {
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const offset = Number(url.searchParams.get("offset"));
    const rows = awardStories(topic).filter((s) => s.title.toLowerCase().includes(q));
    return res.end(
      JSON.stringify(rows.slice(offset, offset + Number(url.searchParams.get("limit")))),
    );
  }
  if (path === "/ott/announcements") return res.end("[]");
  if (path === "/api/v1/ott-releases") return res.end(JSON.stringify({ data: releases }));
  res.end(JSON.stringify({ data: [] }));
}).listen(4185, "127.0.0.1");
