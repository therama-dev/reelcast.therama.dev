import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    search,
  }: {
    children: ReactNode;
    to: string;
    search?: { token?: string };
  }) => <a href={to + (search?.token ? `?token=${search.token}` : "")}>{children}</a>,
}));

import {
  DigestConfirmPage,
  DigestPreferencesPage,
  DigestUnsubscribePage,
} from "@/components/digest/DigestLinkPages";
import { cadenceNames, nextSendLabel } from "@/components/digest/digest-links";

const TOKEN = "tok_abcdefghijklmnopqrstuvwxyz0123";

type Reply = { status?: number; body: unknown };
function stubApi(routes: Record<string, Reply | Reply[]>) {
  const calls: Array<{ path: string; body: unknown }> = [];
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const path = String(input).split("?")[0] ?? "";
    calls.push({ path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const entry = routes[path];
    const reply = Array.isArray(entry) ? entry.shift() : entry;
    if (!reply) throw new Error("Unexpected path " + path);
    return new Response(JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  return { calls, spy };
}

const manage = (data: Record<string, unknown>): Reply => ({
  body: {
    data: {
      email: "r***@example.com",
      status: "pending",
      frequencies: [],
      targetFrequencies: ["daily", "weekly"],
      ...data,
    },
  },
});

afterEach(() => vi.restoreAllMocks());

describe("digest link helpers", () => {
  it("names cadences and the next send in IST", () => {
    expect(cadenceNames(["daily"])).toBe("Daily");
    expect(cadenceNames(["daily", "weekly", "monthly"])).toBe("Daily, Weekly and Monthly");
    expect(nextSendLabel(new Date("2026-12-16T10:00:00Z"))).toMatch(/Thursday at 2:30\sam IST/i);
  });
});

describe("DigestConfirmPage", () => {
  it("confirms with one tap after showing the masked address and cadences", async () => {
    const { calls } = stubApi({
      "/api/digests/manage": manage({ scope: "confirm", state: "valid" }),
      "/api/digests/confirm": { body: { ok: true, state: "confirmed" } },
    });
    render(<DigestConfirmPage token={TOKEN} />);
    expect(await screen.findByText("r***@example.com")).toBeVisible();
    expect(screen.getByText("Daily and Weekly")).toBeVisible();
    expect(calls.map((c) => c.path)).toEqual(["/api/digests/manage"]);

    fireEvent.click(screen.getByRole("button", { name: "Yes, confirm my subscription" }));
    expect(await screen.findByRole("heading", { name: "You're in" })).toBeVisible();
    expect(calls[1]).toEqual({ path: "/api/digests/confirm", body: { token: TOKEN } });
  });

  it("shows the expired state for an old link and the done state for a used one", async () => {
    stubApi({
      "/api/digests/manage": [
        manage({ scope: "confirm", state: "expired" }),
        manage({ scope: "confirm", state: "used", status: "active" }),
      ],
    });
    const { unmount } = render(<DigestConfirmPage token={TOKEN} />);
    expect(await screen.findByRole("heading", { name: "This link has expired" })).toBeVisible();
    unmount();
    render(<DigestConfirmPage token={TOKEN} />);
    expect(await screen.findByRole("heading", { name: "You're in" })).toBeVisible();
  });

  it("treats a missing token as an expired link without calling the API", async () => {
    const { calls } = stubApi({});
    render(<DigestConfirmPage />);
    expect(await screen.findByRole("heading", { name: "This link has expired" })).toBeVisible();
    expect(calls).toHaveLength(0);
  });

  it("reports when the service cannot be reached", async () => {
    stubApi({
      "/api/digests/manage": {
        status: 502,
        body: { error: "Unable to reach the digest service right now." },
      },
    });
    render(<DigestConfirmPage token={TOKEN} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to reach the digest service",
    );
  });
});

describe("DigestUnsubscribePage", () => {
  it("asks once, unsubscribes with one click, then takes an optional reason", async () => {
    const { calls } = stubApi({
      "/api/digests/manage": manage({
        scope: "unsubscribe",
        state: "valid",
        status: "active",
        frequencies: ["monthly"],
      }),
      "/api/digests/unsubscribe": { body: { ok: true, state: "unsubscribed" } },
      "/api/digests/reason": { body: { ok: true } },
    });
    render(<DigestUnsubscribePage token={TOKEN} />);
    expect(await screen.findByRole("heading", { name: "Unsubscribe?" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Or just get fewer emails" })).toHaveAttribute(
      "href",
      `/digest/preferences?token=${TOKEN}`,
    );

    fireEvent.click(screen.getByRole("button", { name: "Unsubscribe" }));
    expect(await screen.findByRole("heading", { name: "You're unsubscribed" })).toBeVisible();
    expect(calls[1]).toEqual({ path: "/api/digests/unsubscribe", body: { token: TOKEN } });

    fireEvent.click(screen.getByRole("button", { name: "Too many emails" }));
    expect(await screen.findByText("Thanks, noted.")).toBeVisible();
    expect(calls[2]).toEqual({
      path: "/api/digests/reason",
      body: { token: TOKEN, reason: "too_many" },
    });
  });

  it("shows the done state straight away when already unsubscribed", async () => {
    stubApi({
      "/api/digests/manage": manage({
        scope: "unsubscribe",
        state: "valid",
        status: "unsubscribed",
      }),
    });
    render(<DigestUnsubscribePage token={TOKEN} />);
    expect(await screen.findByRole("heading", { name: "You're unsubscribed" })).toBeVisible();
    expect(screen.queryByRole("group", { name: "Reason for leaving" })).toBeNull();
  });
});

describe("DigestPreferencesPage", () => {
  it("starts from the current cadences and saves the new choice", async () => {
    const { calls } = stubApi({
      "/api/digests/manage": manage({
        scope: "preferences",
        state: "valid",
        status: "active",
        frequencies: ["daily", "weekly"],
      }),
      "/api/digests/preferences": { body: { ok: true, state: "updated" } },
    });
    render(<DigestPreferencesPage token={TOKEN} />);
    const daily = await screen.findByRole("checkbox", { name: "Daily, every night" });
    expect(daily).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "Monthly, on the last day of the month" }),
    ).not.toBeChecked();

    fireEvent.click(daily);
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Monthly, on the last day of the month" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Saved. You'll get the Weekly and Monthly digest.",
      ),
    );
    expect(calls[1]).toEqual({
      path: "/api/digests/preferences",
      body: { token: TOKEN, frequencies: ["weekly", "monthly"] },
    });
  });

  it("shows the expired page when the link no longer works", async () => {
    stubApi({ "/api/digests/manage": manage({ scope: "preferences", state: "expired" }) });
    render(<DigestPreferencesPage token={TOKEN} />);
    expect(await screen.findByRole("heading", { name: "This link has expired" })).toBeVisible();
  });
});
