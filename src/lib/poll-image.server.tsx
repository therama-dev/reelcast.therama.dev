/**
 * Draws a poll's share image (PNG) from its question and shortlist posters: the link preview card
 * (1200×630), an Instagram/Facebook post (1080×1350) and a story (1080×1920). Satori lays out the
 * JSX below as SVG; resvg turns that into a PNG.
 */
import satori from "satori";
import { Resvg, initWasm } from "@resvg/resvg-wasm";
import jpeg from "jpeg-js";
import resvgWasm from "@resvg/resvg-wasm/index_bg.wasm?url&inline";
import interSemiBold from "@/assets/og/Inter-SemiBold.otf?inline";
import interBold from "@/assets/og/Inter-Bold.otf?inline";
import displayBold from "@/assets/og/InterDisplay-Bold.otf?inline";
import logo from "@/assets/og/logo-128.png?inline";
import { POLL_IMAGE_SIZES, pollPath, type Award, type Poll, type PollImageFormat } from "./polls";

const GOLD = "#f7b500";
const NAVY = "#080e20";
const NAVY_TOP = "#162246";
const TILE = "#16234a";
const MUTED = "#aab6d2";
const HOST = "reelcast.therama.dev";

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

/** What one image shows; the polls index passes its own copy and a few films. */
export type PollCard = {
  kicker: string;
  question: string;
  path: string;
  cta: string;
  tiles: {
    title: string;
    /** The poster or photo from ott-ingest's catalog; null for a title card. */
    image: string | null;
    film: string;
    media: "movie" | "tv" | null;
    tmdbId: number | null;
  }[];
};

export function pollCard(poll: Poll, award: Award): PollCard {
  const n = poll.options.length;
  return {
    kicker: `${award.event} · ${poll.category}`,
    question: poll.question,
    path: pollPath(poll),
    cta: award.mode === "winner" ? `Vote now: ${n} nominees` : `Vote now: ${n} on the shortlist`,
    tiles: poll.options.map((o) => ({
      title: o.film === o.label ? o.label : `${o.label} (${o.film})`,
      image: o.image,
      film: o.film,
      media: o.media,
      tmdbId: o.tmdbId,
    })),
  };
}

type Layout = {
  cols: number;
  rows: number;
  tileW: number;
  gap: number;
  pad: number;
  question: number;
  kicker: number;
  logo: number;
};

const LAYOUTS: Record<PollImageFormat, Layout> = {
  link: { cols: 3, rows: 2, tileW: 150, gap: 14, pad: 56, question: 50, kicker: 20, logo: 34 },
  post: { cols: 4, rows: 2, tileW: 220, gap: 18, pad: 64, question: 60, kicker: 24, logo: 40 },
  story: { cols: 4, rows: 3, tileW: 210, gap: 20, pad: 72, question: 72, kicker: 28, logo: 46 },
};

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

type Tile = { title: string; src: string | null; more?: number };

/** A smaller rendition of a TMDB poster, for drawing share images quickly. */
function smallPoster(url: string, size = "w342"): string {
  return url.replace(/(image\.tmdb\.org\/t\/p\/)[^/]+\//, `$1${size}/`);
}

/** Posters first (in shortlist order), then title cards; the last slot counts what's left. */
async function pickTiles(
  card: PollCard,
  slots: number,
): Promise<{ tiles: Tile[]; complete: boolean }> {
  const resolved = await Promise.all(
    card.tiles.map(async (t) => ({
      title: t.title,
      mapped: t.image !== null,
      url: t.image,
    })),
  );
  const ordered = [...resolved.filter((t) => t.url), ...resolved.filter((t) => !t.url)];
  const overflow = ordered.length > slots;
  const shown = ordered.slice(0, overflow ? slots - 1 : slots);
  const images = await Promise.all(shown.map((t) => (t.url ? imageData(t.url) : null)));
  // A mapped film with no poster yet may only be a slow backend, so the edge retries soon.
  const complete = shown.every((t, i) => (t.url ? images[i] : !t.mapped));
  const tiles: Tile[] = shown.map((t, i) => ({ title: t.title, src: images[i] ?? null }));
  if (overflow) tiles.push({ title: "", src: null, more: ordered.length - shown.length });
  return { tiles, complete };
}

function Logo({ size }: { size: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.3 }}>
      <img src={logo} width={size * 1.2} height={size * 1.2} />
      <div
        style={{
          display: "flex",
          fontFamily: "Inter Display",
          fontWeight: 700,
          fontSize: size,
          color: "#fff",
        }}
      >
        Reelcast
      </div>
    </div>
  );
}

function PosterTile({ tile, width }: { tile: Tile; width: number }) {
  const height = Math.round(width * 1.5);
  const base = {
    width,
    height,
    borderRadius: 12,
    display: "flex",
    overflow: "hidden",
    flexShrink: 0,
  } as const;
  if (tile.src) {
    return (
      <div style={{ ...base, border: "2px solid rgba(255,255,255,0.12)" }}>
        <img src={tile.src} width={width} height={height} style={{ objectFit: "cover" }} />
      </div>
    );
  }
  return (
    <div
      style={{
        ...base,
        background: TILE,
        border: `2px solid ${tile.more ? GOLD : "rgba(170,182,210,0.35)"}`,
        alignItems: "center",
        justifyContent: "center",
        padding: width * 0.08,
        textAlign: "center",
        flexDirection: "column",
      }}
    >
      {tile.more ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div
            style={{
              fontFamily: "Inter Display",
              fontWeight: 700,
              fontSize: width * 0.28,
              color: GOLD,
            }}
          >
            {`+${tile.more}`}
          </div>
          <div style={{ fontWeight: 600, fontSize: width * 0.1, color: MUTED }}>
            more to vote on
          </div>
        </div>
      ) : (
        <div
          style={{
            fontWeight: 700,
            fontSize: Math.max(16, width * 0.11),
            lineHeight: 1.2,
            color: "#fff",
            lineClamp: 5,
            display: "block",
          }}
        >
          {tile.title}
        </div>
      )}
    </div>
  );
}

function Grid({ tiles, layout }: { tiles: Tile[]; layout: Layout }) {
  const rows: Tile[][] = [];
  for (let i = 0; i < tiles.length; i += layout.cols) rows.push(tiles.slice(i, i + layout.cols));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: layout.gap }}>
      {rows.map((row, r) => (
        <div key={r} style={{ display: "flex", gap: layout.gap }}>
          {row.map((tile, i) => (
            <PosterTile key={i} tile={tile} width={layout.tileW} />
          ))}
        </div>
      ))}
    </div>
  );
}

function Heading({ card, layout, maxWidth }: { card: PollCard; layout: Layout; maxWidth: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: layout.kicker * 0.8, maxWidth }}>
      <Logo size={layout.logo} />
      <div
        style={{
          marginTop: layout.kicker,
          fontWeight: 700,
          fontSize: layout.kicker,
          letterSpacing: 2,
          textTransform: "uppercase",
          color: GOLD,
        }}
      >
        {card.kicker}
      </div>
      <div
        style={{
          fontFamily: "Inter Display",
          fontWeight: 700,
          fontSize: layout.question,
          lineHeight: 1.08,
          color: "#fff",
          lineClamp: 4,
          display: "block",
        }}
      >
        {card.question}
      </div>
    </div>
  );
}

function Footer({ card, layout }: { card: PollCard; layout: Layout }) {
  const size = layout.kicker;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: size * 0.6 }}>
      <div
        style={{
          display: "flex",
          alignSelf: "flex-start",
          background: GOLD,
          color: NAVY,
          borderRadius: 999,
          padding: `${size * 0.5}px ${size * 1.1}px`,
          fontWeight: 700,
          fontSize: size * 1.15,
        }}
      >
        {card.cta}
      </div>
      <div style={{ fontWeight: 600, fontSize: size, color: MUTED }}>{`${HOST}${card.path}`}</div>
    </div>
  );
}

function Frame({
  format,
  card,
  tiles,
}: {
  format: PollImageFormat;
  card: PollCard;
  tiles: Tile[];
}) {
  const { width, height } = POLL_IMAGE_SIZES[format];
  const layout = LAYOUTS[format];
  const gridW = layout.cols * layout.tileW + (layout.cols - 1) * layout.gap;
  const shell = {
    width,
    height,
    display: "flex",
    fontFamily: "Inter",
    background: `linear-gradient(180deg, ${NAVY_TOP} 0%, ${NAVY} 100%)`,
    borderTop: `8px solid ${GOLD}`,
    padding: layout.pad,
  } as const;
  if (format === "link") {
    return (
      <div style={{ ...shell, justifyContent: "space-between", alignItems: "center" }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            height: "100%",
          }}
        >
          <Heading card={card} layout={layout} maxWidth={width - gridW - layout.pad * 2 - 40} />
          <Footer card={card} layout={layout} />
        </div>
        <Grid tiles={tiles} layout={layout} />
      </div>
    );
  }
  // Stories keep clear of the app's own header and reply bar.
  const safe = format === "story" ? 100 : 0;
  return (
    <div
      style={{
        ...shell,
        flexDirection: "column",
        justifyContent: "space-between",
        paddingTop: layout.pad + safe,
        paddingBottom: layout.pad + safe,
      }}
    >
      <Heading card={card} layout={layout} maxWidth={width - layout.pad * 2} />
      <div style={{ display: "flex", justifyContent: "center" }}>
        <Grid tiles={tiles} layout={layout} />
      </div>
      <Footer card={card} layout={layout} />
    </div>
  );
}

/** JPEG bytes for a card, and whether every poster made it in (callers cache partial images briefly). */
export async function renderPollImage(
  card: PollCard,
  format: PollImageFormat,
): Promise<{ jpeg: Uint8Array<ArrayBuffer>; complete: boolean }> {
  const layout = LAYOUTS[format];
  const [{ tiles, complete }] = await Promise.all([
    pickTiles(card, layout.cols * layout.rows),
    initRenderer(),
  ]);
  const { width, height } = POLL_IMAGE_SIZES[format];
  const svg = await satori(<Frame format={format} card={card} tiles={tiles} />, {
    width,
    height,
    fonts,
  });
  const image = new Resvg(svg, {
    fitTo: { mode: "width", value: width },
    background: "#080e20",
  }).render();
  // JPEG keeps poster-heavy images small enough for WhatsApp's link previews (about 300 KB).
  const { data } = jpeg.encode(
    { data: image.pixels, width: image.width, height: image.height },
    format === "link" ? 80 : 88,
  );
  image.free();
  return { jpeg: new Uint8Array(data), complete };
}

// ---------------------------------------------------------------------------------------------
// Results snapshot: the poll as it stands, for sharing after a vote and for link previews.

/** One poll's vote right now. Rows come sorted, most votes first. */
export type ResultsCard = {
  kicker: string;
  question: string;
  total: number;
  /** "reelcast.therama.dev/p/abc12", printed on the image. */
  link: string;
  closed: boolean;
  rows: { label: string; detail: string | null; share: number; image: string | null }[];
};

const RESULT_LAYOUTS: Record<
  PollImageFormat,
  { rows: number; poster: number; name: number; pad: number; question: number; kicker: number }
> = {
  link: { rows: 5, poster: 52, name: 21, pad: 48, question: 40, kicker: 18 },
  post: { rows: 6, poster: 80, name: 30, pad: 64, question: 54, kicker: 24 },
  story: { rows: 6, poster: 108, name: 36, pad: 72, question: 66, kicker: 28 },
};

type Row = ResultsCard["rows"][number] & { src: string | null };

function ResultRow({
  row,
  size,
  lead,
}: {
  row: Row;
  size: (typeof RESULT_LAYOUTS)["link"];
  lead: boolean;
}) {
  const w = size.poster;
  const h = Math.round(w * 1.5);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: w * 0.3, width: "100%" }}>
      {row.src ? (
        <img src={row.src} width={w} height={h} style={{ borderRadius: 8, objectFit: "cover" }} />
      ) : (
        <div
          style={{
            display: "flex",
            width: w,
            height: h,
            borderRadius: 8,
            background: TILE,
            border: "2px solid rgba(170,182,210,0.35)",
          }}
        />
      )}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flexGrow: 1,
          flexShrink: 1,
          flexBasis: 0,
          minWidth: 0,
          gap: size.name * 0.3,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              flexGrow: 1,
              flexShrink: 1,
              minWidth: 0,
              paddingRight: size.name * 0.6,
            }}
          >
            <div
              style={{
                display: "block",
                fontWeight: 700,
                fontSize: size.name,
                color: "#fff",
                lineClamp: 1,
              }}
            >
              {row.label}
            </div>
            {row.detail ? (
              <div
                style={{
                  display: "block",
                  fontWeight: 600,
                  fontSize: size.name * 0.72,
                  color: MUTED,
                  lineClamp: 1,
                }}
              >
                {row.detail}
              </div>
            ) : null}
          </div>
          <div
            style={{
              fontFamily: "Inter Display",
              fontWeight: 700,
              fontSize: size.name * 1.1,
              color: lead ? GOLD : "#fff",
              flexShrink: 0,
            }}
          >
            {`${row.share}%`}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            height: size.name * 0.45,
            borderRadius: 999,
            background: "rgba(170,182,210,0.18)",
          }}
        >
          <div
            style={{
              display: "flex",
              width: `${Math.max(row.share, 1)}%`,
              borderRadius: 999,
              background: lead ? GOLD : "#7d8bb0",
            }}
          />
        </div>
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
  const { width, height } = POLL_IMAGE_SIZES[format];
  const size = RESULT_LAYOUTS[format];
  const status =
    card.total === 0
      ? "No votes yet. Be the first."
      : `${card.total.toLocaleString("en-IN")} ${card.total === 1 ? "vote" : "votes"} so far${card.closed ? ", voting closed" : ""}`;
  const heading = (
    <div style={{ display: "flex", flexDirection: "column", gap: size.kicker * 0.7 }}>
      <Logo size={size.kicker * 1.7} />
      <div
        style={{
          marginTop: size.kicker * 0.6,
          fontWeight: 700,
          fontSize: size.kicker,
          letterSpacing: 2,
          textTransform: "uppercase",
          color: GOLD,
        }}
      >
        {card.kicker}
      </div>
      <div
        style={{
          display: "block",
          fontFamily: "Inter Display",
          fontWeight: 700,
          fontSize: size.question,
          lineHeight: 1.08,
          color: "#fff",
          lineClamp: 3,
        }}
      >
        {card.question}
      </div>
      <div style={{ fontWeight: 600, fontSize: size.kicker * 1.1, color: MUTED }}>{status}</div>
    </div>
  );
  const footer = (
    <div
      style={{
        display: "flex",
        flexDirection: format === "link" ? "column" : "row",
        alignItems: format === "link" ? "flex-start" : "center",
        gap: size.kicker * 0.8,
      }}
    >
      <div
        style={{
          display: "flex",
          background: GOLD,
          color: NAVY,
          borderRadius: 999,
          padding: `${size.kicker * 0.45}px ${size.kicker}px`,
          fontWeight: 700,
          fontSize: size.kicker * 1.1,
          whiteSpace: "nowrap",
        }}
      >
        {card.closed ? "See the results" : "Cast your vote"}
      </div>
      <div style={{ fontWeight: 700, fontSize: size.kicker * 1.1, color: "#fff" }}>{card.link}</div>
    </div>
  );
  const list = (
    <div style={{ display: "flex", flexDirection: "column", gap: size.poster * 0.22, flexGrow: 1 }}>
      {rows.map((row, i) => (
        <ResultRow key={i} row={row} size={size} lead={i === 0 && row.share > 0} />
      ))}
    </div>
  );
  const shell = {
    width,
    height,
    display: "flex",
    fontFamily: "Inter",
    background: `linear-gradient(180deg, ${NAVY_TOP} 0%, ${NAVY} 100%)`,
    borderTop: `8px solid ${GOLD}`,
    padding: size.pad,
  } as const;
  if (format === "link") {
    return (
      <div style={{ ...shell, gap: size.pad }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: 470,
            flexShrink: 0,
          }}
        >
          {heading}
          {footer}
        </div>
        <div style={{ display: "flex", alignItems: "center", flexGrow: 1 }}>{list}</div>
      </div>
    );
  }
  const safe = format === "story" ? 100 : 0;
  return (
    <div
      style={{
        ...shell,
        flexDirection: "column",
        justifyContent: "space-between",
        paddingTop: size.pad + safe,
        paddingBottom: size.pad + safe,
      }}
    >
      {heading}
      <div style={{ display: "flex", marginTop: size.kicker, marginBottom: size.kicker }}>
        {list}
      </div>
      {footer}
    </div>
  );
}

/** JPEG bytes for a results snapshot, and whether every poster made it in. */
export async function renderResultsImage(
  card: ResultsCard,
  format: PollImageFormat,
): Promise<{ jpeg: Uint8Array<ArrayBuffer>; complete: boolean }> {
  const shown = card.rows.slice(0, RESULT_LAYOUTS[format].rows);
  const [images] = await Promise.all([
    Promise.all(shown.map((r) => (r.image ? imageData(r.image, "w154") : null))),
    initRenderer(),
  ]);
  const rows = shown.map((r, i) => ({ ...r, src: images[i] ?? null }));
  const { width, height } = POLL_IMAGE_SIZES[format];
  const svg = await satori(<ResultsFrame format={format} card={card} rows={rows} />, {
    width,
    height,
    fonts,
  });
  const image = new Resvg(svg, {
    fitTo: { mode: "width", value: width },
    background: "#080e20",
  }).render();
  const { data } = jpeg.encode(
    { data: image.pixels, width: image.width, height: image.height },
    format === "link" ? 82 : 88,
  );
  image.free();
  return {
    jpeg: new Uint8Array(data),
    complete: shown.every((r, i) => !r.image || images[i]),
  };
}
