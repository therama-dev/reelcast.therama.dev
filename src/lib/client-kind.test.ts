import { describe, expect, it } from "vitest";
import { classifyClient } from "./client-kind";

const chrome =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const iphone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

describe("classifyClient", () => {
  it("treats ordinary browsers as people", () => {
    expect(classifyClient(chrome, "en-IN,en;q=0.9")).toBe("human");
    expect(classifyClient(iphone, "en-GB")).toBe("human");
    expect(classifyClient(`${iphone} [FBAN/FBIOS;FBAV/500.0]`, "en-US")).toBe("human");
  });

  it("treats search engines, AI crawlers and preview bots as crawlers", () => {
    for (const ua of [
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)",
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
      "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
      `${chrome} (compatible; meta-webindexer/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler))`,
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/143.0.0.0 Safari/537.36",
      "TelegramBot (like TwitterBot)",
      "curl/8.14.1",
      "node",
    ]) {
      expect(classifyClient(ua, "en"), ua).toBe("crawler");
    }
  });

  it("counts a browser user agent with no Accept-Language, or no user agent, as a crawler", () => {
    expect(classifyClient(chrome, "")).toBe("crawler");
    expect(classifyClient(chrome, null)).toBe("crawler");
    expect(classifyClient("", "en")).toBe("crawler");
    expect(classifyClient(undefined)).toBe("crawler");
  });

  it("says unknown for anything else", () => {
    expect(classifyClient("SomeApp/2.0", "en")).toBe("unknown");
  });
});
