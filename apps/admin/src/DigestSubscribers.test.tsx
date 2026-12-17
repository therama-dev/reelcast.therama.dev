import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DigestSubscribers } from "./DigestSubscribers";
import { ageLabel, cadenceList, percentOf } from "./digest-types";

vi.mock("./AdminSession", () => ({
  useAdminSession: () => ({ csrf: "admin-csrf", signOut: async () => {} }),
}));

// The page labels ages against the clock, so pin it: the oldest pending signup in the fixture
// (Dec 14, 10:00 UTC) is then exactly 2 days old, whatever day the suite runs.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-16T10:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const summary = {
  generatedAt: "2026-12-16T10:00:00Z",
  days: 30,
  total: 5,
  byStatus: { active: 2, pending: 1, unsubscribed: 1, suppressed: 1 },
  activeByFrequency: { daily: 2, weekly: 1, monthly: 0 },
  trend: [
    { day: "2026-12-15", signups: 2, confirmed: 1, unsubscribed: 1, suppressed: 0 },
    { day: "2026-12-16", signups: 1, confirmed: 1, unsubscribed: 0, suppressed: 1 },
  ],
  funnel: {
    signups: 3,
    confirmSent: 3,
    confirmFailed: 1,
    remindersSent: 1,
    confirmed: 2,
    pending: 1,
    oldestPendingAt: "2026-12-14T10:00:00Z",
  },
  sending: {
    paused: true,
    forcedByEnv: false,
    schedulerEnabled: true,
    next: { sendAt: "2026-12-16T21:00:00Z", frequency: "daily" },
  },
  lastEdition: {
    id: "e1",
    frequency: "weekly",
    windowEnd: "2026-12-12T21:00:00Z",
    status: "skipped",
    sentAt: null,
  },
};
const subscriber = {
  id: "s1",
  email: "riya.sharma@example.com",
  status: "active",
  frequencies: ["daily", "weekly"],
  createdAt: "2026-12-02T10:00:00Z",
  confirmedAt: "2026-12-02T11:00:00Z",
  unsubscribedAt: null,
  suppressedAt: null,
  suppressionReason: null,
  lastSentAt: "2026-12-15T21:01:00Z",
  sentCount: 14,
};
const edition = {
  id: "e1",
  frequency: "daily",
  windowStart: "2026-12-14T21:00:00Z",
  windowEnd: "2026-12-15T21:00:00Z",
  status: "sent",
  subject: "ReelCast Daily: fixture",
  storyCount: 6,
  sentAt: "2026-12-15T21:05:00Z",
  sent: 99,
  queued: 0,
  deferred: 0,
  suppressed: 1,
  cancelled: 0,
  failed: 2,
};

function stubApi(overrides: Record<string, unknown> = {}) {
  const calls: Array<{ path: string; init?: RequestInit }> = [];
  const fetch = vi.fn(async (path: string, init?: RequestInit) => {
    calls.push({ path, init });
    const [route] = path.split("?");
    if (route in overrides) return Response.json(overrides[route]);
    switch (route) {
      case "/api/v2/digests/admin/summary":
        return Response.json({ data: summary });
      case "/api/v2/digests/admin/subscribers":
        return Response.json({ data: [subscriber], total: 1, limit: 25, offset: 0 });
      case "/api/v2/digests/admin/subscribers/s1":
        return Response.json({
          data: {
            ...subscriber,
            generation: 1,
            events: [
              {
                type: "unsubscribed",
                frequency: null,
                metadata: { reason: "too_many" },
                createdAt: "2026-12-16T09:00:00Z",
              },
              {
                type: "confirmed",
                frequency: "daily",
                metadata: {},
                createdAt: "2026-12-02T11:00:00Z",
              },
            ],
            deliveries: [
              {
                id: "d1",
                status: "sent",
                frequency: "daily",
                windowEnd: "2026-12-15T21:00:00Z",
                sentAt: null,
                lastError: null,
              },
            ],
            emails: [
              {
                id: "l1",
                kind: "confirm",
                status: "sent",
                error: null,
                createdAt: "2026-12-02T10:00:00Z",
              },
            ],
          },
        });
      case "/api/v2/digests/admin/editions":
        return Response.json({ data: [edition], total: 1, limit: 25, offset: 0 });
      case "/api/v2/digests/admin/editions/e1":
        return Response.json({
          data: {
            ...edition,
            html: "<p>Stored edition body</p>",
            text: "Stored edition text",
            deliveries: { sent: 99, failed: 2 },
            problems: [
              { id: "d9", email: "kiran@example.org", status: "failed", lastError: "HTTP 422" },
            ],
          },
        });
      case "/api/v2/digests/preview":
        return Response.json({
          data: {
            subject: "ReelCast Daily: next",
            html: "<p>Next daily</p>",
            text: "Next daily text",
            storyCount: 4,
          },
        });
      case "/api/v2/digests/admin/templates/confirmation":
        return Response.json({
          data: {
            subject: "Confirm your ReelCast Digest",
            html: "<p>Confirm</p>",
            text: "Confirm",
          },
        });
      case "/api/v2/digests/admin/emails":
        return Response.json({
          data: [
            {
              id: "l1",
              kind: "confirm",
              status: "failed",
              frequency: "daily",
              error: "Resend HTTP 422",
              email: "kumar@example.invalid",
              createdAt: "2026-12-15T15:35:00Z",
            },
          ],
          total: 1,
          limit: 25,
          offset: 0,
        });
      case "/api/v2/digests/settings/pause":
        return Response.json({ data: { sendPaused: false } });
      case "/api/v2/digests/test-send":
        return Response.json({ ok: true, messageId: "m1", storyCount: 4 });
      default:
        throw new Error("Unexpected API path " + path);
    }
  });
  vi.stubGlobal("fetch", fetch);
  return calls;
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <DigestSubscribers />
    </QueryClientProvider>,
  );
}

describe("digest helpers", () => {
  it("formats cadences, percentages and pending age", () => {
    expect(cadenceList(["daily", "weekly"])).toBe("Daily, Weekly");
    expect(cadenceList([])).toBe("—");
    expect(percentOf(2, 3)).toBe("67%");
    expect(percentOf(1, 0)).toBe("—");
    const now = new Date("2026-12-16T10:00:00Z");
    expect(ageLabel("2026-12-16T07:00:00Z", now)).toBe("3 hours");
    expect(ageLabel("2026-12-11T10:00:00Z", now)).toBe("5 days");
    expect(ageLabel(null, now)).toBe("—");
  });
});

describe("DigestSubscribers", () => {
  it("shows counts, the cadence split and the confirmation funnel", async () => {
    stubApi();
    renderPage();
    expect(await screen.findByText("Sending paused")).toBeVisible();
    const funnel = screen
      .getByRole("heading", { name: "Confirmation funnel, last 30 days" })
      .closest("section")!;
    expect(within(funnel).getByText("67% of signups")).toBeVisible();
    expect(within(funnel).getByText("1 failed")).toBeVisible();
    expect(within(funnel).getByText("oldest 2 days")).toBeVisible();
    expect(screen.getByText(/Weekly · 12 Dec · skipped/)).toBeVisible();
    expect(screen.getByText("Unsubscribes 1 · Suppressed 1 in this period.")).toBeVisible();
  });

  it("asks before resuming sending, then posts with the CSRF token", async () => {
    const calls = stubApi();
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Resume sending" }));
    expect(screen.getByRole("alertdialog", { name: "Confirm sending change" })).toBeVisible();
    expect(calls.some((c) => c.path.includes("settings/pause"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Yes, resume sending" }));
    await waitFor(() =>
      expect(calls.some((c) => c.path === "/api/v2/digests/settings/pause")).toBe(true),
    );
    const post = calls.find((c) => c.path === "/api/v2/digests/settings/pause")!;
    expect(post.init?.method).toBe("POST");
    expect(post.init?.body).toBe(JSON.stringify({ sendPaused: false }));
    expect((post.init?.headers as Record<string, string>)["x-csrf-token"]).toBe("admin-csrf");
  });

  it("disables the switch when the server setting forces the pause", async () => {
    stubApi({
      "/api/v2/digests/admin/summary": {
        data: { ...summary, sending: { ...summary.sending, forcedByEnv: true } },
      },
    });
    renderPage();
    expect(await screen.findByRole("button", { name: "Resume sending" })).toBeDisabled();
  });

  it("lists subscribers with full emails, filters and searches, and opens a timeline", async () => {
    const calls = stubApi();
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Subscribers" }));
    const table = await screen.findByRole("table", { name: "Digest subscribers" });
    expect(
      await within(table).findByRole("button", { name: "riya.sharma@example.com" }),
    ).toBeVisible();
    expect(within(table).getByText("Daily, Weekly")).toBeVisible();

    fireEvent.change(screen.getByRole("combobox", { name: "Status" }), {
      target: { value: "active" },
    });
    fireEvent.change(screen.getByRole("searchbox", { name: "Search email" }), {
      target: { value: " Riya " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() =>
      expect(calls.some((c) => c.path.includes("status=active") && c.path.includes("q=Riya"))).toBe(
        true,
      ),
    );

    fireEvent.click(within(table).getByRole("button", { name: "riya.sharma@example.com" }));
    const panel = screen.getByRole("complementary", { name: "Subscriber details" });
    expect(await within(panel).findByText("Too many emails", { exact: false })).toBeVisible();
    expect(within(panel).getByText(/Unsubscribed ·/)).toBeVisible();
  });

  it("opens a stored edition in the preview with its problem deliveries", async () => {
    stubApi();
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Editions" }));
    const table = await screen.findByRole("table", { name: "Digest editions" });
    expect(await within(table).findByText("99")).toBeVisible();
    fireEvent.click(within(table).getByRole("button", { name: /Preview daily edition/ }));

    const frame = await screen.findByTitle("Email preview");
    expect(frame).toHaveAttribute("sandbox", "");
    expect(frame).toHaveAttribute("srcdoc", "<p>Stored edition body</p>");
    expect(screen.getByText("kiran@example.org", { exact: false })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Text" }));
    expect(screen.getByText("Stored edition text")).toBeVisible();
  });

  it("previews the next edition and the confirmation email, and sends a test only to the typed address", async () => {
    const calls = stubApi();
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Preview" }));
    expect(await screen.findByText("4 stories selected so far", { exact: false })).toBeVisible();

    fireEvent.change(screen.getByLabelText("Send a test of this email to"), {
      target: { value: "me@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send test" }));
    expect(await screen.findByText(/Test sent to me@example.com \(4 stories\)/)).toBeVisible();
    const post = calls.find((c) => c.path === "/api/v2/digests/test-send")!;
    expect(JSON.parse(String(post.init?.body))).toEqual({
      to: "me@example.com",
      frequency: "daily",
    });

    fireEvent.click(screen.getByRole("button", { name: "Confirmation email" }));
    expect(await screen.findByText("Confirm your ReelCast Digest")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Send test" })).toBeNull();
  });

  it("shows the email log with the recipient and the provider error", async () => {
    stubApi();
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Email log" }));
    const table = await screen.findByRole("table", { name: "Digest email log" });
    expect(await within(table).findByText("kumar@example.invalid")).toBeVisible();
    expect(within(table).getByText("Resend HTTP 422")).toBeVisible();
  });
});
