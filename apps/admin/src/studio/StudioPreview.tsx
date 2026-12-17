import type { Orientation, StudioConfig, StudioSettings } from "./studio-types";

const fallback = {
  landscape: { width: 1920, height: 1080 },
  vertical: { width: 1080, height: 1920 },
};
const safeFallback = {
  landscape: { top: 54, bottom: 54, side: 96 },
  vertical: { top: 285, bottom: 285, side: 60 },
};
const logoCorner = {
  tl: "left-[4%] top-[4%]",
  tr: "right-[4%] top-[4%]",
  bl: "left-[4%] bottom-[4%]",
  br: "right-[4%] bottom-[4%]",
  custom: "left-[4%] top-[4%]",
};

/** Instant CSS approximation of one frame. The draft render is the authoritative preview, and the caption says so. */
export function StudioPreview({
  settings,
  orientation,
  config,
}: {
  settings: StudioSettings;
  orientation: Orientation;
  config?: StudioConfig;
}) {
  const canvas = (config?.canvases ?? fallback)[orientation];
  const safe = (config?.safeAreas ?? safeFallback)[orientation];
  const scale = (px: number) => `${(px / canvas.width) * 100}cqw`;
  const { heading, title, captions, logo, background } = settings;
  return (
    <figure className="grid gap-2">
      <div
        role="img"
        aria-label={`Preview, ${canvas.width} by ${canvas.height}`}
        className={`relative overflow-hidden rounded-md border ${orientation === "vertical" ? "mx-auto w-full max-w-[260px]" : "w-full"}`}
        style={{
          aspectRatio: `${canvas.width} / ${canvas.height}`,
          background:
            background.mode === "solid"
              ? background.color
              : "linear-gradient(135deg,#1d3557,#6a040f)",
          containerType: "inline-size",
        }}
      >
        <div
          className="pointer-events-none absolute inset-x-0 border-t border-dashed border-white/40"
          style={{ top: `${(safe.top / canvas.height) * 100}%` }}
        />
        <div
          className="pointer-events-none absolute inset-x-0 border-t border-dashed border-white/40"
          style={{ bottom: `${(safe.bottom / canvas.height) * 100}%` }}
        />
        {heading.enabled && (
          <span
            className="absolute rounded-sm px-[1.2cqw] font-bold"
            style={{
              left: `${(safe.side / canvas.width) * 100}%`,
              top: `${((safe.top + 12) / canvas.height) * 100}%`,
              background: heading.style.bg,
              color: heading.style.fg,
              fontSize: scale(heading.style.sizePx * 0.7),
            }}
          >
            {heading.text || "Heading"}
          </span>
        )}
        {logo.enabled && (
          <span
            className={`absolute rounded-md bg-amber-500 ${logoCorner[logo.position]}`}
            style={{ width: `${logo.sizePct}%`, aspectRatio: "1", opacity: logo.opacity }}
            aria-label="Logo position"
          />
        )}
        {title.enabled && (
          <p
            className="absolute inset-x-[8%] top-[38%] text-center font-extrabold leading-tight"
            style={{ color: title.style.fg, fontSize: scale(title.style.sizePx * 0.7) }}
          >
            {title.text || "Title card"}
          </p>
        )}
        {captions.enabled && (
          <p
            className="absolute inset-x-[8%] text-center font-bold"
            style={{
              fontSize: scale(captions.sizePx * 0.7),
              bottom:
                captions.position === "bottom"
                  ? `${((safe.bottom + 40) / canvas.height) * 100}%`
                  : "45%",
            }}
          >
            <span style={{ color: captions.inactiveColor }}>This is a caption </span>
            <span style={{ color: captions.activeColor }}>preview</span>
          </p>
        )}
      </div>
      <figcaption className="text-xs text-muted-foreground">
        Approximate layout at {canvas.width}×{canvas.height}. Dashed lines mark the safe area. A
        draft render shows the exact result.
      </figcaption>
    </figure>
  );
}
