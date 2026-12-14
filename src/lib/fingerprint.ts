const VID_STORAGE_KEY = "reelcast_vid";
const SID_STORAGE_KEY = "reelcast_sid";

function getCanvasSignal(): string {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 48;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "no-2d";
    ctx.textBaseline = "top";
    ctx.font = "14px Arial, sans-serif";
    ctx.fillStyle = "#f60";
    ctx.fillRect(10, 4, 80, 20);
    ctx.fillStyle = "#069";
    ctx.fillText("Reelcast FP 🎬", 4, 12);
    ctx.fillStyle = "rgba(102, 204, 0, 0.7)";
    ctx.fillText("therama.dev", 12, 26);
    return canvas.toDataURL();
  } catch {
    return "canvas-err";
  }
}

function getWebGLSignal(): string {
  try {
    const canvas = document.createElement("canvas");
    const gl = (canvas.getContext("webgl") || canvas.getContext("experimental-webgl")) as WebGLRenderingContext | null;
    if (!gl) return "no-webgl";
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    if (!dbg) return String(gl.getParameter(gl.RENDERER) ?? "webgl");
    return `${gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL)}|${gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)}`;
  } catch {
    return "webgl-err";
  }
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const data = new TextEncoder().encode(input);
    const hash = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Fallback FNV-1a 64-bit-ish hex if subtle crypto is unavailable (e.g. non-HTTPS local IP)
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

let cachedVisitorId: string | null = null;

export async function getVisitorFingerprint(): Promise<string> {
  if (cachedVisitorId) return cachedVisitorId;
  try {
    const stored = localStorage.getItem(VID_STORAGE_KEY);
    if (stored && stored.length >= 16) {
      cachedVisitorId = stored;
      return stored;
    }
  } catch {
    // Ignore storage access errors
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  const signals = [
    nav.language || "",
    (nav.languages || []).join(","),
    nav.platform || "",
    String(nav.hardwareConcurrency ?? ""),
    String(nav.deviceMemory ?? ""),
    `${screen.width}x${screen.height}x${screen.colorDepth}`,
    String(window.devicePixelRatio ?? 1),
    tz,
    getWebGLSignal(),
    getCanvasSignal(),
  ].join("||");

  const fp = await sha256Hex(signals);
  cachedVisitorId = fp;
  try {
    localStorage.setItem(VID_STORAGE_KEY, fp);
  } catch {
    // Ignore storage quota / private mode errors
  }
  return fp;
}

export function getSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SID_STORAGE_KEY);
    if (existing) return existing;
    const created = typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(SID_STORAGE_KEY, created);
    return created;
  } catch {
    return `${Date.now().toString(36)}`;
  }
}

let lastTrackedPath = "";
let lastTrackedAt = 0;

export async function trackPageView(pathname: string, searchStr = ""): Promise<void> {
  if (typeof window === "undefined") return;
  if (pathname.startsWith("/status") || pathname.startsWith("/admin")) return;

  const now = Date.now();
  if (pathname === lastTrackedPath && now - lastTrackedAt < 2000) return;
  lastTrackedPath = pathname;
  lastTrackedAt = now;

  try {
    const visitorId = await getVisitorFingerprint();
    const sessionId = getSessionId();
    const params = new URLSearchParams(searchStr);

    const payload = JSON.stringify({
      visitorId,
      sessionId,
      path: pathname,
      referrer: document.referrer || null,
      utmSource: params.get("utm_source"),
      utmMedium: params.get("utm_medium"),
      utmCampaign: params.get("utm_campaign"),
      utmContent: params.get("utm_content"),
      language: navigator.language || null,
      screenWidth: window.screen?.width ?? null,
      screenHeight: window.screen?.height ?? null,
    });

    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon("/api/track", blob)) return;
    }

    void fetch("/api/track", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: payload,
      keepalive: true,
    });
  } catch {
    // Never break UI navigation on analytics failure
  }
}
