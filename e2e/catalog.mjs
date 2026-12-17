import { createServer } from "node:http";
import { readFileSync } from "node:fs";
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
// Two ReelCast Originals (one with an image carousel) and one ordinary story the Originals filter must leave out.
const original = (id, title, extra) => ({
  id,
  title,
  source_url: "https://reelcast.therama.dev/article/" + id,
  published_at: "2026-12-14T06:00:00.000Z",
  source_name: "Reelcast Editorial",
  publisher: "Reelcast",
  duplicate_count: 0,
  image_url: null,
  featured: true,
  original: true,
  featured_topics: [],
  ai: { status: "done", isOtt: true, category: null, tag: "ott", summary: title + ".", titles: [] },
  ...extra,
});
const svg = (fill) =>
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="1600" height="900" fill="${fill}"/></svg>`,
  );
const originals = [
  original(
    "11111111-1111-4111-8111-111111111111",
    "This week on OTT in Telugu: 14 to 20 December",
    {
      editorial_sections: ["featured", "ott"],
      editorial: {
        body: "Friday is the busy day.\n\n## If you pick one\n\nMountain Film on Stream.\n\n### Also new\n- Lake Series\n- Valley Film\n\nDates and platforms are as reported when this was compiled and can change.",
        ctaLabel: null,
        ctaUrl: null,
        media: [
          {
            url: svg("#335"),
            alt: "Mountain Film still",
            width: 1600,
            height: 900,
            credit: "Stream",
            cover: true,
          },
          {
            url: svg("#533"),
            alt: "Lake Series still",
            width: 1600,
            height: 900,
            credit: null,
            cover: false,
          },
        ],
      },
    },
  ),
  original("22222222-2222-4222-8222-222222222222", "Box office this morning: Mountain Film holds", {
    editorial_sections: ["featured", "box_office"],
    ai: {
      status: "done",
      isOtt: false,
      category: "box_office",
      tag: "theatrical",
      summary: "s",
      titles: [],
    },
  }),
];
const plainStory = {
  ...original("33333333-3333-4333-8333-333333333333", "Ordinary wire story"),
  original: false,
};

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
const pollCatalog = JSON.parse(
  readFileSync(new URL("./fixtures/poll-catalog.json", import.meta.url), "utf8"),
);
// In-memory stand-in for ott-ingest's awards poll API (/api/v1/polls/*), one vote per voter per poll.
const POLLS_TOKEN = "Bearer e2e-polls-secret-0123456789abcdef0123";
const pollVotes = new Map();
const pollResults = (poll, voter) => {
  const votes = pollVotes.get(poll) ?? new Map();
  const counts = {};
  for (const option of votes.values()) counts[option] = (counts[option] ?? 0) + 1;
  return { poll, counts, total: votes.size, myVote: (voter && votes.get(voter)) ?? null };
};
const pollStore = (req, res, endpoint) => {
  if (req.headers.authorization !== POLLS_TOKEN) {
    res.statusCode = 401;
    return res.end(JSON.stringify({ error: "Unauthorized" }));
  }
  let raw = "";
  req.on("data", (chunk) => (raw += chunk));
  req.on("end", () => {
    const body = JSON.parse(raw || "{}");
    if (endpoint === "results") return res.end(JSON.stringify(pollResults(body.poll, body.voter)));
    if (endpoint === "summary") {
      const polls = {};
      for (const poll of pollVotes.keys())
        if (poll.startsWith(body.award + "-")) {
          const { total, myVote } = pollResults(poll, body.voter);
          if (total || myVote) polls[poll] = { total, myVote };
        }
      return res.end(JSON.stringify({ award: body.award, polls }));
    }
    const votes = pollVotes.get(body.poll) ?? new Map();
    pollVotes.set(body.poll, votes);
    if (votes.has(body.voter)) {
      res.statusCode = 409;
      return res.end(
        JSON.stringify({
          error: "You've already voted in this poll.",
          ...pollResults(body.poll, body.voter),
        }),
      );
    }
    votes.set(body.voter, body.option);
    res.end(JSON.stringify(pollResults(body.poll, body.voter)));
  });
};
createServer((req, res) => {
  res.setHeader("Content-Type", "application/json");
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname;
  // The awards poll catalog, as ott-ingest serves it (a small fixture of its seeded data).
  if (path === "/api/v1/polls/awards") return res.end(JSON.stringify({ data: pollCatalog }));
  const pollEndpoint = path.match(/^\/api\/v1\/polls\/(results|summary|vote)$/);
  if (pollEndpoint && req.method === "POST") return pollStore(req, res, pollEndpoint[1]);
  // Reactions stay off in e2e, as when the secret is unset.
  if (path.startsWith("/api/v1/reactions")) return notFound(res);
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
  if (path === "/ott/announcements" && url.searchParams.get("tag") === "originals")
    return res.end(JSON.stringify(Number(url.searchParams.get("offset")) ? [] : originals));
  const single = path.match(/^\/(?:ott|api\/v1)\/announcements\/([0-9a-f-]{36})$/);
  if (single) {
    const hit = [...originals, plainStory].find((a) => a.id === single[1]);
    if (!hit) res.statusCode = 404;
    return res.end(JSON.stringify(hit ?? { error: "Article not found" }));
  }
  if (path === "/ott/announcements") return res.end("[]");
  if (path === "/api/v1/ott-releases") return res.end(JSON.stringify({ data: releases }));
  res.end(JSON.stringify({ data: [] }));
}).listen(4185, "127.0.0.1");
