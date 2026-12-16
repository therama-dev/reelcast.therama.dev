import { afterEach, describe, expect, it, vi } from "vitest";
import { forwardDigest, isDigestToken } from "@/lib/digest-proxy.server";

afterEach(() => vi.restoreAllMocks());

describe("digest proxy", () => {
  it("accepts only URL-safe tokens of a sane length", () => {
    expect(isDigestToken("A".repeat(43))).toBe(true);
    expect(isDigestToken("abc_-DEF0123456789")).toBe(true);
    expect(isDigestToken("short")).toBe(false);
    expect(isDigestToken("a".repeat(20) + "?x=1")).toBe(false);
    expect(isDigestToken(42)).toBe(false);
  });

  it("asks the backend for JSON and passes its status through without caching", async () => {
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(JSON.stringify({ error: "expired", state: "expired" }), { status: 410 }),
      );
    const res = await forwardDigest("POST", "/api/v1/digests/confirm", { token: "t".repeat(20) });
    expect(res.status).toBe(410);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ error: "expired", state: "expired" });
    const [url, init] = spy.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://ott-api.therama.dev/api/v1/digests/confirm");
    expect((init?.headers as Record<string, string>)["accept"]).toBe("application/json");
    expect(init?.body).toBe(JSON.stringify({ token: "t".repeat(20) }));
  });

  it("returns a 502 when the backend is unreachable or not JSON", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("down"));
    expect((await forwardDigest("GET", "/api/v1/digests/manage?token=x")).status).toBe(502);
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("<html>", { status: 200 }));
    expect((await forwardDigest("GET", "/api/v1/digests/manage?token=x")).status).toBe(502);
  });
});
