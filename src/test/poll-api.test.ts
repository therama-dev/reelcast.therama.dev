import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callStore, clearCatalogCache, currentResults, storeConfig } from "@/lib/poll-store.server";
import { buildCatalog, pollCatalogData } from "@/lib/polls";
import { Route } from "@/routes/api/polls";
import fixture from "../../e2e/fixtures/poll-catalog.json";

// The /api/polls route and its relay to ott-ingest, with ott-ingest replaced by a fetch mock:
// GET /api/v1/polls/awards answers with the catalog fixture, and every other call goes to `store`.
const oscars = buildCatalog(pollCatalogData.parse(fixture)).getAward("oscars")!;
const SECRET = "test-polls-secret-0123456789abcdef";
const ORIGIN = "https://reelcast.test";
const poll = oscars.polls[0]!;
const option = poll.options[0]!.id;
const handlers = (
  Route.options as unknown as {
    server: { handlers: Record<"GET" | "POST", (ctx: { request: Request }) => Promise<Response>> };
  }
).server.handlers;

const json = (body: unknown, status = 200, extra?: HeadersInit) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...extra },
  });
const results = (myVote: string | null = option) => ({
  poll: poll.id,
  counts: { [option]: 3 },
  total: 3,
  myVote,
});
const vote = (body: unknown = { poll: poll.id, option }, headers: HeadersInit = {}) =>
  handlers.POST({
    request: new Request(`${ORIGIN}/api/polls`, {
      method: "POST",
      headers: { origin: ORIGIN, "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
  });
const read = (query: string, cookie?: string) =>
  handlers.GET({
    request: new Request(`${ORIGIN}/api/polls?${query}`, {
      headers: cookie ? { cookie } : {},
    }),
  });

const CATALOG = "/api/v1/polls/awards";
let catalogUp = true;
const store = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  clearCatalogCache();
  catalogUp = true;
  store.mockReset();
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) =>
    String(url).endsWith(CATALOG)
      ? catalogUp
        ? json({ data: fixture })
        : new Response("down", { status: 502 })
      : store(String(url), init),
  );
  vi.stubEnv("REELCAST_REACTIONS_SECRET", SECRET);
  vi.stubEnv("OTT_API_BASE_URL", "http://store.test/");
  vi.stubEnv("OTT_API_ORIGIN_SECRET", "");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-20T12:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("poll store config", () => {
  it("needs a long secret without spaces and an http(s) base", () => {
    expect(storeConfig()).toEqual({ secret: SECRET, base: "http://store.test" });
    vi.stubEnv("REELCAST_REACTIONS_SECRET", "short");
    expect(storeConfig()).toBeNull();
    vi.stubEnv("REELCAST_REACTIONS_SECRET", SECRET + " x");
    expect(storeConfig()).toBeNull();
    vi.stubEnv("REELCAST_REACTIONS_SECRET", SECRET);
    vi.stubEnv("OTT_API_BASE_URL", "ftp://store.test");
    expect(storeConfig()).toBeNull();
    vi.stubEnv("OTT_API_BASE_URL", "");
    expect(storeConfig()?.base).toBe("https://ott-api.therama.dev");
  });

  it("posts to the ott-ingest poll path with the bearer secret", async () => {
    const spy = store.mockResolvedValue(json(results()));
    await callStore(storeConfig()!, "results", { poll: poll.id });
    const [url, init] = spy.mock.calls[0]!;
    expect(String(url)).toBe("http://store.test/api/v1/polls/results");
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>)["Authorization"]).toBe(`Bearer ${SECRET}`);
    expect(init?.body).toBe(JSON.stringify({ poll: poll.id }));
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("gives share images the current results, or null when the store fails", async () => {
    store.mockResolvedValueOnce(json(results(null)));
    expect(await currentResults(poll.id)).toEqual(results(null));
    store.mockRejectedValueOnce(new Error("down"));
    expect(await currentResults(poll.id)).toBeNull();
    vi.stubEnv("REELCAST_REACTIONS_SECRET", "");
    expect(await currentResults(poll.id)).toBeNull();
  });
});

describe("/api/polls", () => {
  it("records a vote, sets the voter cookie and sends only keyed hashes", async () => {
    const spy = store.mockResolvedValue(json(results()));
    const res = await vote(undefined, { "cf-connecting-ip": "203.0.113.9" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("set-cookie")).toMatch(
      /^reelcast_poll=[a-f0-9]{64}\.\d{10}\.[a-f0-9]{64}; Path=\/api\/polls; HttpOnly; SameSite=Lax/,
    );
    expect(res.headers.get("set-cookie")).toContain("Secure");
    expect(await res.json()).toEqual(results());
    const sent = JSON.parse(String(spy.mock.calls[0]![1]?.body));
    expect(sent).toEqual({
      poll: poll.id,
      option,
      voter: expect.stringMatching(/^[a-f0-9]{64}$/),
      network: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
    expect(JSON.stringify(sent)).not.toContain("203.0.113.9");
  });

  it("keeps the same voter hash for a returning browser", async () => {
    const spy = store.mockResolvedValue(json(results()));
    const first = await vote();
    const cookie = first.headers.get("set-cookie")!.split(";")[0]!;
    spy.mockResolvedValue(json(results()));
    const second = await vote(undefined, { cookie });
    expect(second.headers.get("set-cookie")).toBeNull();
    const voters = spy.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).voter);
    expect(voters[0]).toBe(voters[1]);
  });

  it("passes on a repeat vote with the first pick, and a closed poll", async () => {
    store.mockResolvedValueOnce(
      json({ error: "You've already voted in this poll.", ...results() }, 409),
    );
    const repeat = await vote();
    expect(repeat.status).toBe(409);
    expect(await repeat.json()).toEqual({
      error: "You've already voted in this poll.",
      ...results(),
    });

    store.mockResolvedValueOnce(json({ error: "closed", ...results() }, 410));
    expect((await vote()).status).toBe(410);
  });

  it("closes voting locally after the award's close time without calling the store", async () => {
    const spy = store;
    vi.setSystemTime(new Date(oscars.closesAt).getTime() + 1000);
    expect((await vote()).status).toBe(410);
    expect(spy).not.toHaveBeenCalled();
  });

  it("passes on the store's rate limit with a retry time", async () => {
    store.mockResolvedValueOnce(json({ error: "slow" }, 429, { "retry-after": "60" }));
    const res = await vote();
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
  });

  it("rejects bad requests before reaching the store", async () => {
    const spy = store;
    expect((await vote(undefined, { origin: "https://elsewhere.test" })).status).toBe(403);
    expect((await vote({ poll: "nope", option })).status).toBe(404);
    expect((await vote({ poll: poll.id, option: "not-a-nominee" })).status).toBe(400);
    expect((await vote({ poll: poll.id, option, extra: 1 })).status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it("answers 503 when polls aren't configured or the store is down", async () => {
    store.mockRejectedValueOnce(new Error("down"));
    expect((await vote()).status).toBe(503);
    store.mockResolvedValueOnce(new Response("oops", { status: 500 }));
    expect((await read(`poll=${poll.id}`)).status).toBe(503);
    vi.stubEnv("REELCAST_REACTIONS_SECRET", "");
    expect((await vote()).status).toBe(503);
    expect((await read(`poll=${poll.id}`)).status).toBe(503);
  });

  it("reads one poll's results and an award's summary", async () => {
    const spy = store.mockResolvedValueOnce(json(results(null)));
    const one = await read(`poll=${poll.id}`);
    expect(await one.json()).toEqual(results(null));
    expect(String(spy.mock.calls[0]![0])).toBe("http://store.test/api/v1/polls/results");

    const summary = { award: oscars.key, polls: { [poll.id]: { total: 3, myVote: null } } };
    spy.mockResolvedValueOnce(json(summary));
    const award = await read("award=oscars");
    expect(await award.json()).toEqual(summary);
    expect(String(spy.mock.calls[1]![0])).toBe("http://store.test/api/v1/polls/summary");
    expect((await read("poll=nope")).status).toBe(404);
    expect((await read("award=emmys")).status).toBe(404);
  });

  it("answers 503 while ott-ingest's catalog can't be read, and uses its last copy after", async () => {
    catalogUp = false;
    expect((await vote()).status).toBe(503);
    expect((await read(`poll=${poll.id}`)).status).toBe(503);
    expect(store).not.toHaveBeenCalled();

    catalogUp = true;
    store.mockImplementation(async () => json(results()));
    expect((await vote()).status).toBe(200);
    // Past the 5-minute cache the catalog is down again: the copy already held still answers.
    catalogUp = false;
    vi.setSystemTime(new Date("2026-12-20T12:10:00Z"));
    expect((await read(`poll=${poll.id}`)).status).toBe(200);
  });

  it("refuses an answer from the store that isn't a poll result", async () => {
    store.mockResolvedValueOnce(json({ hello: "world" }));
    expect((await read(`poll=${poll.id}`)).status).toBe(502);
  });
});
