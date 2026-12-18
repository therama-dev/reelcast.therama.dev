/**
 * Draws a poll's share images in the ReelCast Originals / Polls design: the link preview card
 * (1200×630), the Instagram and Facebook feed post (1080×1350) and the story (1080×1920). Satori lays
 * out the JSX below as SVG, resvg draws it, and jpeg-js writes a baseline JPEG.
 *
 * Every image is exactly its format's size and under MAX_IMAGE_BYTES, so the same file passes each
 * social platform's checks (Instagram is the strictest on shape, Bluesky on bytes). Long names are
 * clamped or set smaller inside the frame; they never make the image bigger.
 */
import satori from "satori";
import { Resvg, initWasm } from "@resvg/resvg-wasm";
import jpeg from "jpeg-js";
import resvgWasm from "@resvg/resvg-wasm/index_bg.wasm?url&inline";
import interSemiBold from "@/assets/og/Inter-SemiBold.otf?inline";
import interBold from "@/assets/og/Inter-Bold.otf?inline";
import displayBold from "@/assets/og/InterDisplay-Bold.otf?inline";
import logo from "@/assets/og/logo-128.png?inline";
import { POLL_IMAGE_SIZES, type PollImageFormat } from "./polls";
import {
  POLL_CTA,
  resultsStatus,
  type PollBrand,
  type PollCard,
  type ResultsCard,
} from "./poll-brand";

export { pollCard } from "./poll-brand";

const GOLD = "#f7b500";
const NAVY = "#080e20";
const BAND = "#0f1730";
const TILE = "#16234a";
const TRACK = "#1d2a52";
const MUTED = "#aab6d2";
const DIM = "#5d6b93";

/** Bluesky takes at most 1,000,000 bytes per image; this leaves room for any re-encoding on the way. */
export const MAX_IMAGE_BYTES = 900_000;
const QUALITY_STEPS = [88, 82, 76, 70, 64, 58, 52];

function dataUrlBytes(dataUrl: string): Uint8Array<ArrayBuffer> {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

let ready: Promise<void> | null = null;
function initRenderer(): Promise<void> {
  ready ??= initWasm(dataUrlBytes(resvgWasm)).catch((err: unknown) => {
    // initWasm refuses a second call; anything else means the next request should retry.
    if (!String(err).includes("Already initialized")) {
      ready = null;
      throw err;
    }
  });
  return ready;
}

const fonts = [
  {
    name: "Inter",
    data: dataUrlBytes(interSemiBold).buffer,
    weight: 600 as const,
    style: "normal" as const,
  },
  {
    name: "Inter",
    data: dataUrlBytes(interBold).buffer,
    weight: 700 as const,
    style: "normal" as const,
  },
  {
    name: "Inter Display",
    data: dataUrlBytes(displayBold).buffer,
    weight: 700 as const,
    style: "normal" as const,
  },
];

async function imageData(url: string, size?: string): Promise<string | null> {
  try {
    const res = await fetch(smallPoster(url, size), { signal: AbortSignal.timeout(4_000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(jpeg|png)/.test(type)) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return `data:${type.split(";")[0]};base64,${btoa(binary)}`;
  } catch {
    return null;
  }
}

/** A smaller rendition of a TMDB poster, for drawing share images quickly. */
function smallPoster(url: string, size = "w342"): string {
  return url.replace(/(image\.tmdb\.org\/t\/p\/)[^/]+\//, `$1${size}/`);
}

type Tile = { title: string; src: string | null; more?: number };

/** Posters first (in shortlist order), then title cards; the last slot counts what's left. */
async function pickTiles(
  card: PollCard,
  slots: number,
): Promise<{ tiles: Tile[]; complete: boolean }> {
  const ordered = [...card.tiles.filter((t) => t.image), ...card.tiles.filter((t) => !t.image)];
  const overflow = ordered.length > slots;
  const shown = ordered.slice(0, overflow ? slots - 1 : slots);
  const images = await Promise.all(shown.map((t) => (t.image ? imageData(t.image) : null)));
  // A film whose poster didn't load may only be a slow source, so the edge retries soon.
  const complete = shown.every((t, i) => !t.image || images[i]);
  const tiles: Tile[] = shown.map((t, i) => ({ title: t.title, src: images[i] ?? null }));
  if (overflow) tiles.push({ title: "", src: null, more: ordered.length - shown.length });
  return { tiles, complete };
}

// ---------------------------------------------------------------------------------------------
// Shared pieces of the design.

type Scale = {
  pad: number;
  logo: number;
  lockup: number;
  event: number;
  pill: number;
  line: number;
};

const SCALES: Record<PollImageFormat, Scale> = {
  link: { pad: 56, logo: 52, lockup: 28, event: 22, pill: 20, line: 24 },
  post: { pad: 72, logo: 64, lockup: 34, event: 24, pill: 22, line: 32 },
  story: { pad: 72, logo: 64, lockup: 34, event: 24, pill: 22, line: 34 },
};

/** Stories keep clear of Instagram's own header (top) and reply bar (bottom). */
const STORY_SAFE = { top: 180, bottom: 280 };

/** The headline shrinks with its length so long categories stay inside the frame. */
export function headlineSize(text: string, format: PollImageFormat): number {
  const base = format === "link" ? 64 : format === "story" ? 88 : 96;
  if (text.length <= 18) return base;
  if (text.length <= 30) return Math.round(base * 0.78);
  if (text.length <= 44) return Math.round(base * 0.66);
  return Math.round(base * 0.56);
}

function Lockup({ s }: { s: Scale }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: Math.round(s.logo * 0.3) }}>
      <img src={logo} width={s.logo} height={s.logo} />
      <div
        style={{
          display: "flex",
          fontFamily: "Inter Display",
          fontWeight: 700,
          fontSize: s.lockup,
          color: "#fff",
        }}
      >
        <span>ReelCast Originals</span>
        <span style={{ color: DIM, margin: "0 0.3em" }}>/</span>
        <span style={{ color: GOLD }}>Polls</span>
      </div>
    </div>
  );
}

function Header({ brand, format }: { brand: PollBrand; format: PollImageFormat }) {
  const s = SCALES[format];
  const story = format === "story";
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 24,
        background: story ? NAVY : BAND,
        padding: story ? "0 0 28px" : format === "link" ? `20px ${s.pad}px` : `32px ${s.pad}px`,
        borderBottom: `4px solid ${GOLD}`,
        flexShrink: 0,
      }}
    >
      <Lockup s={s} />
      <div
        style={{
          display: "block",
          fontWeight: 600,
          fontSize: s.event,
          color: MUTED,
          maxWidth: format === "link" ? 420 : 340,
          lineClamp: 1,
          textAlign: "right",
        }}
      >
        {brand.event}
      </div>
    </div>
  );
}

function Pill({ brand, s }: { brand: PollBrand; s: Scale }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
      <div
        style={{
          display: "flex",
          background: GOLD,
          color: NAVY,
          fontWeight: 700,
          fontSize: s.pill,
          padding: `${Math.round(s.pill * 0.36)}px ${Math.round(s.pill * 0.82)}px`,
          borderRadius: 999,
        }}
      >
        {brand.pill}
      </div>
      {brand.counter ? (
        <div style={{ display: "flex", fontWeight: 600, fontSize: s.event, color: MUTED }}>
          {brand.counter}
        </div>
      ) : null}
    </div>
  );
}

function Headline({ text, format }: { text: string; format: PollImageFormat }) {
  const size = headlineSize(text, format);
  return (
    <div
      style={{
        display: "block",
        fontFamily: "Inter Display",
        fontWeight: 700,
        fontSize: size,
        lineHeight: 1.04,
        letterSpacing: -Math.round(size / 32),
        color: "#fff",
        lineClamp: format === "link" ? 3 : 2,
      }}
    >
      {text}
    </div>
  );
}

function Intro({ brand, format }: { brand: PollBrand; format: PollImageFormat }) {
  const s = SCALES[format];
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 14,
        padding: format === "story" ? "48px 0 40px" : `44px ${s.pad}px 28px`,
        flexShrink: 0,
      }}
    >
      <Pill brand={brand} s={s} />
      <Headline text={brand.headline} format={format} />
      <div style={{ display: "block", fontSize: s.line, color: MUTED, lineClamp: 2 }}>
        {brand.line}
      </div>
    </div>
  );
}

function Cta({ format }: { format: PollImageFormat }) {
  const story = format === "story";
  return (
    <div
      style={{
        display: "flex",
        background: GOLD,
        color: NAVY,
        fontWeight: 700,
        fontSize: story ? 34 : format === "link" ? 20 : 24,
        padding: story ? "22px 40px" : format === "link" ? "14px 20px" : "18px 28px",
        borderRadius: story ? 16 : 14,
        whiteSpace: "nowrap",
        flexShrink: 0,
      }}
    >
      {POLL_CTA}
    </div>
  );
}

function Footer({
  status,
  closes,
  format,
}: {
  status: string;
  closes: string | null;
  format: PollImageFormat;
}) {
  if (format === "story") {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 18,
          marginTop: "auto",
        }}
      >
        <div style={{ display: "flex", fontWeight: 700, fontSize: 30, color: "#fff" }}>
          {status}
        </div>
        {closes ? (
          <div style={{ display: "flex", fontSize: 26, color: MUTED }}>{closes}</div>
        ) : null}
        <Cta format={format} />
      </div>
    );
  }
  const s = SCALES[format];
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 24,
        marginTop: "auto",
        padding: `24px ${s.pad}px 44px`,
        flexShrink: 0,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
        <div style={{ display: "flex", fontWeight: 700, fontSize: 28, color: "#fff" }}>
          {status}
        </div>
        {closes ? (
          <div style={{ display: "flex", fontSize: 22, color: MUTED }}>{closes}</div>
        ) : null}
      </div>
      <Cta format={format} />
    </div>
  );
}

function shellStyle(format: PollImageFormat) {
  const { width, height } = POLL_IMAGE_SIZES[format];
  return {
    width,
    height,
    display: "flex",
    flexDirection: "column",
    fontFamily: "Inter",
    color: "#fff",
    background: NAVY,
    overflow: "hidden",
    ...(format === "story"
      ? { padding: `${STORY_SAFE.top}px ${SCALES.story.pad}px ${STORY_SAFE.bottom}px` }
      : {}),
  } as const;
}

/** The link card: brand on the left, the poll's tiles or standings on the right. */
function LinkLayout({
  brand,
  summary,
  children,
}: {
  brand: PollBrand;
  summary: string;
  children: React.ReactNode;
}) {
  const s = SCALES.link;
  return (
    <div style={shellStyle("link")}>
      <Header brand={brand} format="link" />
      <div style={{ display: "flex", flexGrow: 1, gap: 44, padding: `36px ${s.pad}px 40px` }}>
        <div
          style={{ display: "flex", flexDirection: "column", gap: 14, width: 440, flexShrink: 0 }}
        >
          <Pill brand={{ ...brand, counter: null }} s={s} />
          <Headline text={brand.headline} format="link" />
          <div style={{ display: "block", fontSize: s.line, color: MUTED, lineClamp: 2 }}>
            {summary}
          </div>
          <div style={{ display: "flex", marginTop: "auto" }}>
            <Cta format="link" />
          </div>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
            flexGrow: 1,
            flexBasis: 0,
            minWidth: 0,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Vote now: poster tiles, no numbers.

const TILE_GRID: Record<
  PollImageFormat,
  { cols: number; rows: number; h: number; titles: boolean }
> = {
  link: { cols: 3, rows: 2, h: 196, titles: false },
  post: { cols: 3, rows: 2, h: 300, titles: true },
  story: { cols: 3, rows: 3, h: 252, titles: true },
};

function PosterTile({ tile, height, title }: { tile: Tile; height: number; title: boolean }) {
  const box = {
    display: "flex",
    height,
    borderRadius: 14,
    overflow: "hidden",
    background: TILE,
  } as const;
  const face = tile.more ? (
    <div
      style={{
        ...box,
        border: `2px solid ${GOLD}`,
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          display: "flex",
          fontFamily: "Inter Display",
          fontWeight: 700,
          fontSize: Math.round(height * 0.24),
          color: GOLD,
        }}
      >
        {`+${tile.more}`}
      </div>
      <div style={{ display: "flex", fontWeight: 600, fontSize: 20, color: MUTED }}>
        more to vote on
      </div>
    </div>
  ) : tile.src ? (
    <div style={{ ...box, justifyContent: "center" }}>
      <img src={tile.src} height={height} width={Math.round(height / 1.5)} />
    </div>
  ) : (
    <div
      style={{
        ...box,
        border: "2px solid rgba(170,182,210,0.35)",
        alignItems: "flex-end",
        padding: 16,
      }}
    >
      <div
        style={{
          display: "block",
          fontWeight: 700,
          fontSize: 22,
          lineHeight: 1.2,
          color: "#fff",
          lineClamp: 4,
        }}
      >
        {tile.title}
      </div>
    </div>
  );
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        flexGrow: 1,
        flexBasis: 0,
        minWidth: 0,
      }}
    >
      {face}
      {title ? (
        <div style={{ display: "block", fontWeight: 700, fontSize: 26, height: 32, lineClamp: 1 }}>
          {tile.src ? tile.title : ""}
        </div>
      ) : null}
    </div>
  );
}

function TileGrid({ tiles, format }: { tiles: Tile[]; format: PollImageFormat }) {
  const grid = TILE_GRID[format];
  const rows: Tile[][] = [];
  for (let i = 0; i < tiles.length; i += grid.cols) rows.push(tiles.slice(i, i + grid.cols));
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: format === "link" ? 14 : 24,
        padding: format === "post" ? `0 ${SCALES.post.pad}px` : 0,
      }}
    >
      {rows.map((row, r) => (
        <div key={r} style={{ display: "flex", gap: format === "link" ? 14 : 24 }}>
          {[...row, ...Array<null>(grid.cols - row.length).fill(null)].map((tile, i) =>
            tile ? (
              <PosterTile key={i} tile={tile} height={grid.h} title={grid.titles} />
            ) : (
              <div key={i} style={{ display: "flex", flexGrow: 1, flexBasis: 0 }} />
            ),
          )}
        </div>
      ))}
    </div>
  );
}

function VoteFrame({
  format,
  card,
  tiles,
}: {
  format: PollImageFormat;
  card: PollCard;
  tiles: Tile[];
}) {
  if (format === "link") {
    return (
      <LinkLayout brand={card} summary={card.status}>
        <TileGrid tiles={tiles} format={format} />
      </LinkLayout>
    );
  }
  return (
    <div style={shellStyle(format)}>
      <Header brand={card} format={format} />
      <Intro brand={card} format={format} />
      <TileGrid tiles={tiles} format={format} />
      <Footer status={card.status} closes={card.closes} format={format} />
    </div>
  );
}

/** The highest JPEG quality that keeps the file under MAX_IMAGE_BYTES. Baseline JPEG. */
export function encodeJpeg(
  pixels: Uint8Array,
  width: number,
  height: number,
): Uint8Array<ArrayBuffer> {
  let size = 0;
  for (const quality of QUALITY_STEPS) {
    const { data } = jpeg.encode({ data: pixels, width, height }, quality);
    const out = new Uint8Array(data);
    if (out.byteLength < MAX_IMAGE_BYTES) return out;
    size = out.byteLength;
  }
  // The flat navy design never gets near the limit; an image this large is a bug, not a post.
  throw new Error(`Share image is ${size} bytes at the lowest quality`);
}

async function draw(node: React.ReactElement, format: PollImageFormat) {
  const { width, height } = POLL_IMAGE_SIZES[format];
  const svg = await satori(node, { width, height, fonts });
  const image = new Resvg(svg, {
    fitTo: { mode: "width", value: width },
    background: NAVY,
  }).render();
  try {
    if (image.width !== width || image.height !== height) {
      throw new Error(`Share image drew at ${image.width}×${image.height}, not ${width}×${height}`);
    }
    return encodeJpeg(image.pixels, image.width, image.height);
  } finally {
    image.free();
  }
}

/** JPEG bytes for a card, and whether every poster made it in (callers cache partial images briefly). */
export async function renderPollImage(
  card: PollCard,
  format: PollImageFormat,
): Promise<{ jpeg: Uint8Array<ArrayBuffer>; complete: boolean }> {
  const grid = TILE_GRID[format];
  const [{ tiles, complete }] = await Promise.all([
    pickTiles(card, grid.cols * grid.rows),
    initRenderer(),
  ]);
  const bytes = await draw(<VoteFrame format={format} card={card} tiles={tiles} />, format);
  return { jpeg: bytes, complete };
}

// ---------------------------------------------------------------------------------------------
// Standings: the poll as it stands, for social posts, sharing after a vote and link previews.

const ROWS: Record<PollImageFormat, { rows: number; h: number; poster: number; name: number }> = {
  link: { rows: 3, h: 92, poster: 50, name: 24 },
  post: { rows: 6, h: 98, poster: 56, name: 32 },
  story: { rows: 6, h: 104, poster: 58, name: 34 },
};

type Row = ResultsCard["rows"][number] & { src: string | null };

function ResultRow({
  row,
  format,
  gold,
  leader,
}: {
  row: Row;
  format: PollImageFormat;
  gold: boolean;
  leader: number;
}) {
  const size = ROWS[format];
  const posterH = Math.round(size.poster * 1.43);
  const bar = format === "link" ? 8 : 10;
  const link = format === "link";
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: link ? 18 : 24,
        height: size.h,
        padding: link ? "0 16px 0 10px" : "0 24px 0 14px",
        borderRadius: link ? 14 : 16,
        background: gold ? TILE : NAVY,
        flexShrink: 0,
      }}
    >
      {row.src ? (
        <img src={row.src} width={size.poster} height={posterH} style={{ borderRadius: 8 }} />
      ) : (
        <div
          style={{
            display: "flex",
            width: size.poster,
            height: posterH,
            borderRadius: 8,
            background: TRACK,
            flexShrink: 0,
          }}
        />
      )}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 6,
          flexGrow: 1,
          flexShrink: 1,
          flexBasis: 0,
          minWidth: 0,
        }}
      >
        <div style={{ display: "block", fontWeight: 700, fontSize: size.name, lineClamp: 1 }}>
          {row.label}
        </div>
        {row.detail && !link ? (
          <div style={{ display: "block", fontSize: 22, color: MUTED, lineClamp: 1 }}>
            {row.detail}
          </div>
        ) : null}
        <div style={{ display: "flex", height: bar, borderRadius: bar / 2, background: TRACK }}>
          <div
            style={{
              display: "flex",
              height: bar,
              borderRadius: bar / 2,
              width: `${leader > 0 ? Math.max(2, Math.round((row.share / leader) * 100)) : 0}%`,
              background: gold ? GOLD : DIM,
            }}
          />
        </div>
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          width: link ? 92 : 130,
          flexShrink: 0,
          fontFamily: "Inter Display",
          fontWeight: 700,
          fontSize: link ? 36 : format === "story" ? 50 : 48,
          color: gold ? GOLD : "#fff",
        }}
      >
        {`${row.share}%`}
      </div>
    </div>
  );
}

function ResultsFrame({
  format,
  card,
  rows,
}: {
  format: PollImageFormat;
  card: ResultsCard;
  rows: Row[];
}) {
  const leader = rows[0]?.share ?? 0;
  const list = rows.map((row, i) => (
    <ResultRow
      key={i}
      row={row}
      format={format}
      gold={i < card.highlight && row.share > 0}
      leader={leader}
    />
  ));
  const status = resultsStatus(card);
  if (format === "link") {
    const more = card.rows.length - rows.length;
    return (
      <LinkLayout brand={card} summary={`${card.line} ${status}.`}>
        {list}
        {more > 0 ? (
          <div style={{ display: "flex", fontSize: 20, color: MUTED, paddingLeft: 12 }}>
            {`${more} more in the running`}
          </div>
        ) : null}
      </LinkLayout>
    );
  }
  return (
    <div style={shellStyle(format)}>
      <Header brand={card} format={format} />
      <Intro brand={card} format={format} />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          padding: format === "post" ? `0 ${SCALES.post.pad}px` : 0,
        }}
      >
        {list}
      </div>
      <Footer status={status} closes={card.closes} format={format} />
    </div>
  );
}

/** JPEG bytes for a results snapshot, and whether every poster made it in. */
export async function renderResultsImage(
  card: ResultsCard,
  format: PollImageFormat,
): Promise<{ jpeg: Uint8Array<ArrayBuffer>; complete: boolean }> {
  const shown = card.rows.slice(0, ROWS[format].rows);
  const [images] = await Promise.all([
    Promise.all(shown.map((r) => (r.image ? imageData(r.image, "w154") : null))),
    initRenderer(),
  ]);
  const rows = shown.map((r, i) => ({ ...r, src: images[i] ?? null }));
  return {
    jpeg: await draw(<ResultsFrame format={format} card={card} rows={rows} />, format),
    complete: shown.every((r, i) => !r.image || images[i]),
  };
}
