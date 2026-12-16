/**
 * Says whether the request a page is being built for came from a person's browser or a machine.
 * The website server sends this to the backend as `x-reelcast-client`, so API insights can split
 * calls made for people from calls made for search engines, AI crawlers and preview bots.
 */
export type ClientKind = "human" | "crawler" | "unknown";

const MACHINE_UA =
  /bot\b|bot\/|crawl|spider|slurp|scrap|headless|phantom|puppeteer|playwright|selenium|lighthouse|pagespeed|preview|externalhit|webindexer|facebookcatalog|meta-|whatsapp|telegram|discord|slack|skype|embedly|flipboard|mastodon|friendica|pleroma|misskey|bluesky|cardyb|feed|rss|monitor|uptime|pingdom|statuscake|check|python|curl|wget|httpie|go-http|java\/|okhttp|axios|node-fetch|undici|^node$|libwww|httpclient|ahrefs|semrush|mj12|dotbot|petal|bytespider|yandex|baidu|bingpreview|gptbot|chatgpt|oai-searchbot|claude|anthropic|perplexity|cohere|amazonbot|applebot|google-|googleother|duckassist|exabot|exasearch|keenable|diderot|trendiction|ccbot|archive|vercel-screenshot/i;

export function classifyClient(
  userAgent: string | null | undefined,
  acceptLanguage?: string | null,
): ClientKind {
  const ua = (userAgent ?? "").trim();
  if (!ua) return "crawler";
  if (MACHINE_UA.test(ua)) return "crawler";
  // Real browsers always send Accept-Language; headless crawlers that copy a browser user agent often do not.
  if (acceptLanguage !== undefined && !(acceptLanguage ?? "").trim()) return "crawler";
  if (/^Mozilla\/5\.0 /.test(ua)) return "human";
  return "unknown";
}
