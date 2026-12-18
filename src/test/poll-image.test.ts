import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import jpeg from "jpeg-js";
import { POLL_IMAGE_SIZES, buildCatalog, pollCatalogData, type PollImageFormat } from "@/lib/polls";
import {
  closingLine,
  highlightCount,
  pollBrand,
  pollCard,
  resultsStatus,
  type ResultsCard,
} from "@/lib/poll-brand";
import { MAX_IMAGE_BYTES, renderPollImage, renderResultsImage } from "@/lib/poll-image.server";
import fixture from "../../e2e/fixtures/poll-catalog.json";

const catalog = buildCatalog(pollCatalogData.parse(fixture));
const goldenGlobes = catalog.getAward("golden-globes")!;
const oscars = catalog.getAward("oscars")!;
const formats: PollImageFormat[] = ["link", "post", "story"];

/** Random noise compresses worst of all, so a poster of it is the hardest case for the byte limit. */
function noisyPoster(): ArrayBuffer {
  const width = 342;
  const height = 513;
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < data.length; i++) data[i] = (i * 2654435761) >>> 24;
  return new Uint8Array(jpeg.encode({ data, width, height }, 95).data).buffer;
}

/** Width, height and whether the JPEG is baseline (SOF0), read from its frame header. */
function jpegInfo(bytes: Uint8Array) {
  let i = 2;
  while (i < bytes.length) {
    const marker = bytes[i + 1]!;
    const length = (bytes[i + 2]! << 8) | bytes[i + 3]!;
    if (marker >= 0xc0 && marker <= 0xc2) {
      return {
        baseline: marker === 0xc0,
        height: (bytes[i + 5]! << 8) | bytes[i + 6]!,
        width: (bytes[i + 7]! << 8) | bytes[i + 8]!,
      };
    }
    i += 2 + length;
  }
  throw new Error("no frame header");
}

describe("poll share images", () => {
  beforeEach(() => {
    const poster = noisyPoster();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response(poster.slice(0), { headers: { "content-type": "image/jpeg" } }),
      ),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("carries the ReelCast Originals / Polls brand, the category and its close", () => {
    const poll = goldenGlobes.polls[0]!;
    const brand = pollBrand(poll, goldenGlobes, Date.parse("2026-12-20T00:00:00Z"));
    expect(brand.event).toBe(goldenGlobes.event);
    expect(brand.pill).toBe(poll.section);
    expect(brand.headline).toBe(poll.category);
    expect(brand.counter).toBe(`Category 1 of ${goldenGlobes.polls.length}`);
    expect(pollBrand(oscars.polls[0]!, oscars).pill).toBe("Shortlist");
    expect(highlightCount(goldenGlobes)).toBe(1);
    expect(highlightCount(oscars)).toBe(5);
  });

  it("says when voting closes in US Eastern time", () => {
    const at = { closesAt: "2027-01-11T01:00:00Z" };
    expect(closingLine(at, Date.parse("2026-12-20T00:00:00Z"))).toBe(
      "Voting closes Jan 10, 8 PM ET",
    );
    expect(closingLine({ closesAt: "2027-01-21T13:30:00Z" }, 0)).toBe(
      "Voting closes Jan 21, 8:30 AM ET",
    );
    expect(closingLine(at, Date.parse("2027-01-12T00:00:00Z"))).toBe("Voting closed");
    expect(resultsStatus({ total: 1412, closed: false })).toBe("1,412 votes so far");
    expect(resultsStatus({ total: 0, closed: false })).toBe("No votes yet. Be the first.");
  });

  // Every image is the exact size each platform expects and stays under the strictest byte limit,
  // so no post is turned away for its image.
  it.each(formats)(
    "draws the vote-now %s image at its exact size, baseline, under 900 KB",
    async (format) => {
      const poll = oscars.polls.reduce((a, b) => (b.options.length > a.options.length ? b : a));
      const card = pollCard(poll, oscars);
      card.headline = "Best Performance by a Female Actor in a Motion Picture – Musical or Comedy";
      const { jpeg: bytes, complete } = await renderPollImage(card, format);
      const info = jpegInfo(bytes);
      expect(info).toEqual({ baseline: true, ...POLL_IMAGE_SIZES[format] });
      expect(bytes.byteLength).toBeLessThan(MAX_IMAGE_BYTES);
      expect(complete).toBe(true);
    },
  );

  it.each(formats)(
    "draws the standings %s image at its exact size, baseline, under 900 KB",
    async (format) => {
      const poll = oscars.polls[0]!;
      const card: ResultsCard = {
        ...pollBrand(poll, oscars),
        total: 412,
        closed: false,
        highlight: highlightCount(oscars),
        rows: poll.options.map((o, i) => ({
          label: `${o.label} with a much longer name than any real nominee has`,
          detail: o.detail ?? null,
          share: Math.max(0, 30 - i * 3),
          image: o.image,
        })),
      };
      const { jpeg: bytes } = await renderResultsImage(card, format);
      expect(jpegInfo(bytes)).toEqual({ baseline: true, ...POLL_IMAGE_SIZES[format] });
      expect(bytes.byteLength).toBeLessThan(MAX_IMAGE_BYTES);
    },
  );

  it("still draws when no poster loads, and says so", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("no", { status: 502 })),
    );
    const poll = goldenGlobes.polls.find((p) => p.options.some((o) => o.image))!;
    const { jpeg: bytes, complete } = await renderPollImage(pollCard(poll, goldenGlobes), "post");
    expect(jpegInfo(bytes).width).toBe(1080);
    expect(complete).toBe(false);
  });
});
