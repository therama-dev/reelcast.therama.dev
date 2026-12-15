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
createServer((req, res) => {
  res.setHeader("Content-Type", "application/json");
  const path = new URL(req.url, "http://localhost").pathname;
  if (path === "/ott/announcements") return res.end("[]");
  if (path === "/api/v1/ott-releases") return res.end(JSON.stringify({ data: releases }));
  res.end(JSON.stringify({ data: [] }));
}).listen(4185, "127.0.0.1");
