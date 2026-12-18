// Mirrors the backend contract in ott-ingest `src/studio/spec.ts` (openapi.yaml: StudioSettings, StudioProject).
export type Orientation = "landscape" | "vertical";
export type FontId = "montserrat-bold" | "montserrat-extrabold" | "montserrat-regular";
export type TextStyle = {
  bg: string;
  fg: string;
  accent: string;
  fontId: FontId;
  sizePx: number;
  align: "left" | "center" | "right";
};

export type StudioSettings = {
  schemaVersion: 1;
  logo: {
    enabled: boolean;
    assetId: string | null;
    position: "tl" | "tr" | "bl" | "br" | "custom";
    xPct?: number;
    yPct?: number;
    sizePct: number;
    opacity: number;
  };
  heading: { enabled: boolean; text: string; style: TextStyle };
  title: {
    enabled: boolean;
    text: string;
    durationSec: number;
    style: TextStyle;
    animation: "none" | "fade" | "slide";
  };
  captions: {
    enabled: boolean;
    preset: "karaoke";
    fontId: FontId;
    sizePx: number;
    activeColor: string;
    inactiveColor: string;
    position: "bottom" | "middle";
    maxWordsPerGroup: number;
  };
  narration: { voice: string; audioSpeed: number; lufs: -16 };
  transitions: { type: "cut" | "fade"; durationSec: number };
  background: { mode: "blur-fill" | "solid"; color: string };
};

export type StudioScriptSegment = {
  text: string;
  pause_after: "none" | "short" | "medium";
  pace: "slow" | "normal" | "brisk";
  emphasis: string[];
};
export type StudioScript = {
  script: null | {
    source: "claude" | "verbatim" | "admin";
    segments: StudioScriptSegment[];
    wordCount: number;
    estimatedSeconds: number;
    tooLong: boolean;
    styleWarnings: string[];
  };
  model: string | null;
  promptVersion: string | null;
  narration: null | { hash: string; ready: boolean; durationSec?: number; state?: string };
  revision: number;
};
export type StudioInput =
  | { kind: "internal_article"; articleId: string }
  | { kind: "external_article"; url: string }
  | { kind: "text" | "script"; text: string };

export type StudioProject = {
  id: string;
  sequence: string;
  title: string;
  orientation: Orientation;
  articleId: string | null;
  articleUrl: string | null;
  input: StudioInput;
  status: "draft" | "archived";
  settings: StudioSettings;
  defaultsVersion: number | null;
  voice: string;
  audioSpeed: number;
  revision: number;
  createdBy: string;
  createdAt: string;
  updatedBy: string | null;
  updatedAt: string;
};
export type StudioDefaults = {
  settings: StudioSettings;
  version: number;
  updatedAt: string | null;
  updatedBy: string | null;
};
export type StudioConfig = {
  canvases: Record<Orientation, { width: number; height: number }>;
  fps: number;
  safeAreas: Record<Orientation, { top: number; bottom: number; side: number }>;
  presets: {
    key: string;
    label: string;
    width: number;
    height: number;
    minSeconds?: number;
    maxSeconds?: number;
  }[];
  limits: {
    maxItems: number;
    maxClipBytes: number;
    maxClipSeconds: number;
    maxTotalSeconds: number;
    maxImageBytes: number;
  };
  voices: { id: string; label: string }[];
};
export type StudioTiming =
  { mode: "fixed"; seconds: number } | { mode: "narration"; segmentIds: number[] };
export type StudioMedia = {
  id: string;
  kind: "image" | "clip";
  position: number;
  origin: "upload" | "article" | "url" | "tmdb";
  sourceUrl: string | null;
  name: string | null;
  attribution: string | null;
  licenceNote: string | null;
  bytes: number;
  mime: string;
  width: number;
  height: number;
  durationMs: number | null;
  hasAudio: boolean | null;
  fit: "cover" | "contain" | "blur-pad";
  focus: { x: number; y: number } | null;
  timing: StudioTiming;
  clip: { inSec: number; outSec: number; onShort: "hold" | "loop" } | null;
  hasThumb: boolean;
};
export type StudioAsset = { id: string; width: number; height: number; bytes: number };
export type StudioRender = {
  id: string;
  projectId: string;
  kind: "narration" | "draft" | "master" | "derivative";
  preset: string | null;
  status: "queued" | "running" | "completed" | "failed" | "cancelled";
  stage: "narration" | "compose" | "encode" | "validation" | "archive";
  lastError: string | null;
  artifact: {
    duration: number;
    width: number;
    height: number;
    bytes: number;
    sha256: string;
  } | null;
  timings: Record<string, number> | null;
  archiveStatus: "pending" | "verified" | "failed";
  videoId: string | null;
  videoPath: string | null;
  createdBy: string;
  createdAt: string;
  finishedAt: string | null;
};
export type StudioTag = {
  kind: "movie" | "tv" | "person" | "keyword" | "genre";
  label: string;
  tmdbId: number | null;
  source: "tmdb" | "admin" | "article";
};
export type StudioTagCandidate = {
  kind: "movie" | "tv" | "person";
  tmdbId: number;
  label: string;
  year: string | null;
  note: string | null;
};

export type StudioVideo = {
  id: string;
  renderId: string;
  projectId: string;
  title: string;
  role: "master" | "derivative";
  preset: string | null;
  orientation: Orientation;
  width: number;
  height: number;
  durationMs: number;
  bytes: number;
  path: string;
  verifiedAt: string;
  articles: { articleId: string; source: "creation" | "admin" }[];
};
