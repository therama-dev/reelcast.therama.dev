/**
 * Show-limit for the home page awards polls banner. Cookie rc_awards_banner holds how many times
 * the banner has been seen ("1" or "2"), or "x" once the visitor voted, opened the polls or chose
 * Not now. It is readable by the page (not HttpOnly) and expires after the Oscar nominations.
 */
export const BANNER_COOKIE = "rc_awards_banner";
export const BANNER_MAX_SHOWS = 2;
/** The banner stops for everyone when the Oscar nominations are announced. */
export const BANNER_ENDS_AT = Date.parse("2027-01-21T13:30:00Z");
const SESSION_KEY = "rc_awards_banner_session";

export function readBannerCookie(cookie: string): string | undefined {
  return cookie
    .split(";")
    .map((piece) => piece.trim())
    .find((piece) => piece.startsWith(BANNER_COOKIE + "="))
    ?.slice(BANNER_COOKIE.length + 1);
}

export function shouldShowBanner(value: string | undefined, now = Date.now()): boolean {
  if (now >= BANNER_ENDS_AT || value === "x") return false;
  const shown = Number(value);
  return !(Number.isFinite(shown) && shown >= BANNER_MAX_SHOWS);
}

/** The cookie value after one more showing. */
export function afterShown(value: string | undefined): string {
  const shown = Number(value);
  const n = Number.isFinite(shown) && shown > 0 ? shown : 0;
  return String(Math.min(BANNER_MAX_SHOWS, n + 1));
}

function writeCookie(value: string) {
  const expires = new Date(BANNER_ENDS_AT + 86_400_000).toUTCString();
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${BANNER_COOKIE}=${value}; Path=/; Expires=${expires}; SameSite=Lax${secure}`;
}

/** Whether to show the banner now: within the limit, and not already shown in this session. */
export function bannerDue(): boolean {
  if (typeof document === "undefined") return false;
  try {
    if (window.sessionStorage.getItem(SESSION_KEY)) return false;
  } catch {
    // No session storage: rely on the cookie alone.
  }
  return shouldShowBanner(readBannerCookie(document.cookie));
}

/** Counts one showing (after the banner has been on screen for a moment). */
export function countBannerShown() {
  writeCookie(afterShown(readBannerCookie(document.cookie)));
  try {
    window.sessionStorage.setItem(SESSION_KEY, "1");
  } catch {
    // Ignore: the cookie still limits it.
  }
}

/** Stops the banner for good: the visitor voted, opened the polls or chose Not now. */
export function stopBanner() {
  if (typeof document === "undefined") return;
  writeCookie("x");
}
