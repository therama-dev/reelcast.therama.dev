import { createServerFn } from "@tanstack/react-start";
import { getCatalogData } from "./poll-store.server";
import type { PollCatalogData } from "./polls";

/** The awards polls catalog from ott-ingest, for pages and the home page banner. */
export const getPollCatalog = createServerFn({ method: "GET" }).handler(() => getCatalogData());

// In the browser, moving between poll pages reuses one copy for five minutes.
let held: { at: number; value: Promise<PollCatalogData> } | null = null;

export function loadPollCatalog(): Promise<PollCatalogData> {
  if (typeof window === "undefined") return getPollCatalog();
  if (!held || Date.now() - held.at > 5 * 60 * 1000) {
    const value = getPollCatalog();
    held = { at: Date.now(), value };
    value.catch(() => {
      if (held?.value === value) held = null;
    });
  }
  return held.value;
}
