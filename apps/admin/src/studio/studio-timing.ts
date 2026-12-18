import type { StudioMedia } from "./studio-types";

/** Seconds an item adds to the video. Clips use their trimmed length. */
export function itemSeconds(item: StudioMedia) {
  if (item.kind === "clip" && item.clip) return Math.max(0, item.clip.outSec - item.clip.inSec);
  return item.timing.mode === "fixed" ? item.timing.seconds : 0; // narration-timed items get their length from the voice
}
