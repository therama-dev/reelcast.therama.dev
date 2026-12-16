import { useSyncExternalStore } from "react";

/**
 * This browser's picks, { pollId: optionId }, kept in localStorage so the category lists can show
 * Voted badges and progress without a request per poll. The signed vote cookie on the server is
 * the source of truth; the award summary call fills this back in if it is cleared.
 */
export const BALLOT_KEY = "rc_ballot_v1";
const CHANGE = "rc-ballot-change";
const EMPTY: Readonly<Record<string, string>> = Object.freeze({});

let cached: { raw: string | null; value: Record<string, string> } | null = null;

function read(): Record<string, string> {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(BALLOT_KEY);
  } catch {
    return EMPTY;
  }
  if (cached && cached.raw === raw) return cached.value;
  let value: Record<string, string> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      value = Object.fromEntries(
        Object.entries(parsed).filter((e): e is [string, string] => typeof e[1] === "string"),
      );
    }
  } catch {
    value = {};
  }
  cached = { raw, value };
  return value;
}

/** Records picks the server reports, keeping any already stored. */
export function rememberVotes(votes: Record<string, string>) {
  if (typeof window === "undefined") return;
  const current = read();
  const next = { ...current };
  let changed = false;
  for (const [poll, option] of Object.entries(votes)) {
    if (next[poll] !== option) {
      next[poll] = option;
      changed = true;
    }
  }
  if (!changed) return;
  try {
    window.localStorage.setItem(BALLOT_KEY, JSON.stringify(next));
  } catch {
    return;
  }
  window.dispatchEvent(new Event(CHANGE));
}

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === BALLOT_KEY) onChange();
  };
  window.addEventListener(CHANGE, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** The stored ballot; empty during server rendering and the first client render. */
export function useBallot(): Readonly<Record<string, string>> {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
