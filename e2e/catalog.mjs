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
    { group: "film", name: "Picture", nominees: [{ name: "Mountain Film" }, { name: "Valley Film" }] },
    { group: "tv", name: "Series", nominees: [{ name: "Lake Series" }] },
  ],
});
const awardStories = (topic) =>
  Array.from({ length: 21 }, (_, i) => ({
    id: topic + "-" + i,
    title: (i ? "Awards story " + i : "Mountain Film leads the race"),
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
    return res.end(JSON.stringify(rows.slice(offset, offset + Number(url.searchParams.get("limit")))));
  }
  if (path === "/ott/announcements") return res.end("[]");
  if (path === "/api/v1/ott-releases") return res.end(JSON.stringify({ data: releases }));
  res.end(JSON.stringify({ data: [] }));
}).listen(4185, "127.0.0.1");
