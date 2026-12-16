import { createServer } from "node:http";
const releases = ["movie", "tv"].map((mediaType, i) => ({
  id: String(i),
  title: i ? "Lake Series" : "Mountain Film",
  mediaType,
  releaseDate: "2025-05-02",
  languages: ["te"],
  platformKey: i ? "stream" : "cinema",
  platformName: i ? "Stream" : "Cinema",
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

createServer((req, res) => {
  res.setHeader("Content-Type", "application/json");
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname;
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
