import { it, expect } from "vitest";
import { normalizeLanguages } from "../lib/languages";
import { parseDate, parseView, toKey } from "../lib/calendar-search";
import { reactionSummary } from "../lib/reactions";
import { getVideoEmbedUrl } from "../lib/video-embed";

it.each([
  ["hi", "hin", "Hindi"],
  ["ml", "mal", "Malayalam"],
  ["ta", "tam", "Tamil"],
  ["te", "tel", "Telugu"],
  ["kn", "kan", "Kannada"],
  ["en", "eng", "English"],
  ["mr", "mar", "Marathi"],
  ["bn", "ben", "Bengali"],
  ["pa", "pan", "Punjabi"],
  ["gu", "guj", "Gujarati"],
  ["or", "odi", "Odia"],
  ["bh", "bho", "Bhojpuri"],
  ["as", "asm", "Assamese"],
  ["ur", "urd", "Urdu"],
  ["ko", "kor", "Korean"],
  ["ja", "jpn", "Japanese"],
  ["es", "spa", "Spanish"],
  ["fr", "fra", "French"],
  ["de", "deu", "German"],
  ["it", "ita", "Italian"],
  ["pt", "por", "Portuguese"],
  ["ru", "rus", "Russian"],
  ["ar", "ara", "Arabic"],
  ["zh", "zho", "Chinese"],
  ["th", "tha", "Thai"],
  ["tr", "tur", "Turkish"],
  ["id", "ind", "Indonesian"],
  ["nl", "nld", "Dutch"],
  ["pl", "pol", "Polish"],
  ["sv", "swe", "Swedish"],
  ["no", "nor", "Norwegian"],
  ["hu", "hun", "Hungarian"],
  ["he", "heb", "Hebrew"],
  ["af", "afr", "Afrikaans"],
])("merges %s and %s aliases into %s", (short, long, name) => {
  expect(normalizeLanguages([" " + short.toUpperCase() + " ", long, name.toLowerCase()])).toEqual([
    name,
  ]);
});
it.each([
  "unknown",
  "N/A",
  "na",
  "None",
  "null",
  "other",
  "various",
  "ALL",
  "pan india",
  "pan-india",
  "pan india languages",
  "multilingual",
  "multi-language",
  "multi language",
  "  ",
])("excludes placeholder %j without changing order", (value) => {
  expect(normalizeLanguages(["fr", value, "ta", "fra"])).toEqual(["French", "Tamil"]);
});
for (const field of ["like", "excited", "useful", "wow", "dislike", "total"]) {
  it.each([-1, 0.5, "1", null, undefined, Infinity])(
    "rejects invalid " + field + " count %s",
    (value) => {
      const summary = {
        id: "fe11beef-0000-4000-8000-000000000001",
        myReaction: null,
        counts: { like: 0, excited: 0, useful: 0, wow: 0, dislike: 0 },
        total: 0,
      };
      expect(reactionSummary.parse(summary)).toEqual(summary);
      const invalid =
        field === "total"
          ? { ...summary, total: value }
          : { ...summary, counts: { ...summary.counts, [field]: value } };
      const result = reactionSummary.safeParse(invalid);
      expect(result.error?.issues[0]?.path).toEqual(
        field === "total" ? ["total"] : ["counts", field],
      );
    },
  );
}
it.each(["day", "week", "month", "Day", "weekly", "", null, 1, ["day"]])(
  "calendar view %j",
  (value) => {
    expect(parseView(value)).toBe(value === "day" || value === "week" ? value : "month");
  },
);
it.each([
  "2024-2-01",
  "2024-01-1",
  "24-01-01",
  "2024/01/01",
  "2024-01-01T00:00Z",
  " 2024-01-01",
  20240101,
  null,
])("drops malformed date %j", (value) => expect(parseDate(value)).toBe(""));
it.each(["2024-02-29", "2025-01-01", "2026-12-31"])("round trips local midnight %s", (key) =>
  expect(parseDate(toKey(new Date(key + "T00:00:00")))).toBe(key),
);
for (const host of [
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "www.youtube-nocookie.com",
]) {
  it.each(["watch?v=", "embed/", "shorts/", "live/"])("canonicalizes " + host + "/%s", (path) => {
    expect(getVideoEmbedUrl("http://" + host + "/" + path + "A_bc-123456#tracking")).toBe(
      "https://www.youtube-nocookie.com/embed/A_bc-123456?autoplay=1&playsinline=1",
    );
  });
}
