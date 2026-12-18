import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cityLabel,
  fieldHints,
  generateBody,
  imageProblem,
  jobMessage,
  theatreWeekOf,
  todayInIndia,
  weekOf,
} from "./OriginalsAdmin";
import { runLabel } from "./OriginalsRuns";
import { createAdminRouter } from "./router";

beforeEach(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Row = Record<string, unknown> & {
  id: string;
  revision: number;
  articleId: string | null;
  hidden: boolean;
  media: Record<string, unknown>[];
};

/** A small in-memory version of the admin Originals API, enough to drive the page end to end. */
function fakeBackend(
  enabled = true,
  generate?: { claude: boolean; warnings: string[] },
  ideas: Record<string, unknown>[] = [],
  runs: Record<string, unknown>[] = [],
  pollPosts: Record<string, unknown>[] = [],
) {
  const rows: Row[] = [];
  const pollSettings = {
    enabled: false,
    approval: true,
    paused: false,
    destinations: ["facebook", "instagram", "threads"],
    minVotes: 20,
    endDate: "2027-03-15",
  };
  const hidden = new Set<string>();
  const jobs = new Map<
    string,
    {
      id: string;
      draftId: string | null;
      state: string;
      reason: string | null;
      tries: number;
      polls: number;
      target: Row;
    }
  >();
  const calls: { method: string; path: string; body: unknown; csrf: string | null }[] = [];
  let n = 0;
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const view = (r: Row) => ({
    ...r,
    mediaCount: r.media.length,
    coverUrl: r.media.find((m) => m.cover)?.url ?? null,
  });
  const fetch = vi.fn(async (path: string, request?: RequestInit) => {
    const method = request?.method ?? "GET";
    const body = request?.body ? JSON.parse(String(request.body)) : undefined;
    calls.push({ method, path, body, csrf: new Headers(request?.headers).get("x-csrf-token") });
    if (path === "/api/session") return json({ authenticated: true, csrf: "fixture" });
    if (path === "/api/status") return json({});
    const base = "/api/v2/editorial/originals";
    if (path === base && method === "GET") {
      return json({
        data: rows.map(view),
        enabled,
        types: ["ott_weekly", "theatre_daily", "feature"],
        languages: ["Telugu", "Tamil"],
        cities: ["mumbai", "pune"],
        destinations: ["telegram"],
        ...(generate
          ? {
              claude: generate.claude,
              generateTypes: [
                "ott_weekly",
                "ott_daily",
                "theatre_weekly",
                "theatre_daily",
                "box_office_daily",
              ],
            }
          : {}),
      });
    }
    if (path === base + "/poll-posts" && method === "GET") {
      const active = ["planned", "approved", "preparing", "queued"];
      return json({
        data: {
          upcoming: pollPosts.filter((p) => active.includes(p.status as string)),
          history: pollPosts.filter((p) => !active.includes(p.status as string)),
          polls: POLL_INFO,
          settings: pollSettings,
        },
      });
    }
    if (path === base + "/poll-posts/approve") {
      const ids: string[] =
        body.ids ?? pollPosts.filter((p) => p.postDate === body.date).map((p) => p.id as string);
      for (const p of pollPosts)
        if (ids.includes(p.id as string) && (p.status === "planned" || p.status === "skipped"))
          Object.assign(p, { status: "approved", reason: null });
      return json({ data: { approved: ids } });
    }
    if (path === base + "/poll-posts/pause") {
      pollSettings.paused = body.paused;
      return json({ data: { paused: body.paused } });
    }
    const pollPost = path.match(/\/poll-posts\/(\d+)(\/skip)?$/);
    if (pollPost) {
      const p = pollPosts.find((x) => x.id === pollPost[1])!;
      if (pollPost[2]) Object.assign(p, { status: "skipped", reason: "Skipped by an editor." });
      else {
        if (body.poll) Object.assign(p, { polls: [body.poll], captions: {}, captionEdited: false });
        if (body.captions)
          Object.assign(p, {
            captions: { ...(p.captions as object), ...body.captions },
            captionEdited: true,
          });
      }
      return json({ data: p });
    }
    if (path === base + "/report") {
      return json({
        data: {
          day: "2027-01-05",
          yesterday: {
            day: "2027-01-04",
            counts: { published: 1, drafted: 1, skipped: 2, failed: 1, planned: 0, generating: 0 },
          },
          today: [
            { type: "ott_daily", scope: "telugu", at: "08:00" },
            { type: "theatre_daily", scope: "vizag", at: "12:00" },
          ],
          waitingDrafts: [
            {
              id: "00000000-0000-4000-8000-0000000000d1",
              title: "Held guide",
              type: "ott_daily",
              warnings: 2,
            },
          ],
          missed: 1,
          claude: { tasks: 3, requests: 3, errors: 0, limit: 5 },
        },
      });
    }
    if (path.startsWith(base + "/runs?")) {
      const all = path.endsWith("status=all");
      return json({ data: runs.filter((r) => all || r.status === "failed"), auto: true });
    }
    const retry = path.match(/\/runs\/(\d+)\/retry$/);
    if (retry) {
      const run = runs.find((r) => r.id === retry[1])!;
      Object.assign(run, { status: "planned", reason: null });
      return json({ ok: true });
    }
    if (path === base + "/ideas") {
      return json({
        data: ideas.filter((i) => !hidden.has(i.key as string)),
        hiddenCount: hidden.size,
      });
    }
    if (path === base + "/ideas/hide") {
      hidden.add(body.key);
      return json({ ok: true });
    }
    if (path === base + "/ideas/restore") {
      hidden.clear();
      return json({ ok: true });
    }
    if (path === base + "/generate" && method === "POST") {
      const row: Row = {
        id: `00000000-0000-4000-8000-00000000000${++n}`,
        title: `This week on OTT in ${body.language}: ${body.from} to ${body.to}, with two titles`,
        summary: "Two titles reach streaming this week.",
        body: "Two titles this week.\n\n## Arriving this week\n\n### Mountain Film\n\nNetflix, 18 December.",
        ctaLabel: null,
        ctaUrl: null,
        originalType: "ott_weekly",
        language: body.language,
        city: null,
        destinations: [],
        revision: 1,
        articleId: null,
        hidden: false,
        origin: "claude",
        media: [],
        checkWarnings: generate?.warnings ?? [],
        updatedAt: "2026-12-16T10:00:00Z",
        publishedAt: null,
      };
      const job = {
        id: String(jobs.size + 1),
        draftId: null,
        state: "queued",
        reason: null,
        tries: 0,
        polls: 0,
        target: row,
      };
      jobs.set(job.id, job);
      return json({ data: job }, 202);
    }
    const jobPath = path.match(/^\/api\/v2\/editorial\/originals\/jobs\/(\d+)$/);
    if (jobPath) {
      const job = jobs.get(jobPath[1]!)!;
      // The second poll finds the job finished and its draft saved.
      if (++job.polls >= 2 && job.state === "queued") {
        if (!rows.includes(job.target)) rows.push(job.target);
        else
          Object.assign(job.target, { body: "A fresh intro.", revision: job.target.revision + 1 });
        Object.assign(job, {
          state: "done",
          draftId: job.target.id,
          reason: job.target.checkWarnings.length
            ? `${job.target.checkWarnings.length} warning(s)`
            : null,
        });
      }
      const { target: _target, polls: _polls, ...view } = job;
      return json({ data: view });
    }
    if (path === base && method === "POST") {
      const row: Row = {
        ...body,
        id: `00000000-0000-4000-8000-00000000000${++n}`,
        revision: 1,
        articleId: null,
        hidden: false,
        origin: "manual",
        media: [],
        checkWarnings: [],
        updatedAt: "2026-12-16T10:00:00Z",
        publishedAt: null,
      };
      rows.push(row);
      return json({ data: view(row) }, 201);
    }
    const one = path.match(/^\/api\/v2\/editorial\/(originals|drafts)\/([0-9a-f-]{36})(\/.*)?$/);
    const row = one && rows.find((r) => r.id === one[2]);
    if (!row) return json({ error: "Original not found." }, 404);
    const rest = one![3] ?? "";
    if (one![1] === "drafts" && rest === "/publish") {
      if (body.revision !== row.revision) return json({ error: "The draft changed." }, 409);
      row.articleId = row.id;
      return json({ data: { ...view(row) } });
    }
    if (rest === "" && method === "GET") return json({ data: view(row) });
    if (rest === "" && method === "PUT") {
      if (body.revision !== row.revision)
        return json({ error: "Someone else changed this Original. Reopen it before saving." }, 409);
      Object.assign(row, body, { revision: row.revision + 1 });
      return json({ data: view(row) });
    }
    if (rest === "/regenerate" && method === "POST") {
      const job = {
        id: String(jobs.size + 1),
        draftId: row.id,
        state: "queued",
        reason: null,
        tries: 0,
        polls: 0,
        target: row,
      };
      jobs.set(job.id, job);
      return json({ data: job }, 202);
    }
    if (rest === "/unpublish" || rest === "/restore") {
      row.hidden = rest === "/unpublish";
      return json({ data: view(row) });
    }
    if (rest === "/media" && method === "POST") {
      row.media.push({
        id: `11111111-1111-4111-8111-11111111111${row.media.length}`,
        position: row.media.length,
        url: "data:image/png;base64," + body.image,
        alt: body.alt,
        credit: body.credit,
        width: null,
        height: null,
        cover: row.media.length === 0,
      });
      return json({ data: row.media.at(-1) }, 201);
    }
    if (rest === "/media" && method === "GET") return json({ data: row.media });
    if (rest === "/media/order" && method === "PUT") {
      row.media = body.ids.map((id: string, i: number) => ({
        ...row.media.find((m) => m.id === id)!,
        position: i,
        cover: id === body.coverId,
      }));
      return json({ data: row.media });
    }
    throw new Error("Unexpected API call " + method + " " + path);
  });
  vi.stubGlobal("fetch", fetch);
  return { rows, calls, fetch };
}

const POLL_INFO = {
  "gg84-best-director": {
    award: "golden-globes",
    event: "84th Golden Globes",
    category: "Best Director",
    section: "Film",
    closesAt: "2027-01-11T00:30:00.000Z",
    open: true,
  },
  "gg84-best-screenplay": {
    award: "golden-globes",
    event: "84th Golden Globes",
    category: "Best Screenplay",
    section: "Film",
    closesAt: "2027-01-11T00:30:00.000Z",
    open: true,
  },
  "oscars99-original-song": {
    award: "oscars",
    event: "99th Oscars",
    category: "Original Song",
    section: "Shortlists",
    closesAt: "2027-01-21T13:30:00.000Z",
    open: true,
  },
};

function pollPost(id: string, fields: Record<string, unknown>): Record<string, unknown> {
  return {
    id,
    postDate: "2099-12-21",
    slot: "evening",
    slotAt: "2099-12-21T12:30:00Z",
    kind: "poll",
    polls: ["gg84-best-director"],
    format: "feed",
    status: "planned",
    snapshot: null,
    votesAtSnapshot: null,
    captions: {},
    captionEdited: false,
    imageUrls: [],
    destinations: ["facebook", "instagram", "threads"],
    approvedBy: null,
    reason: null,
    deliveries: [],
    ...fields,
  };
}

function renderAt(path: string) {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={cache}>
      <RouterProvider router={createAdminRouter(createMemoryHistory({ initialEntries: [path] }))} />
    </QueryClientProvider>,
  );
}

async function startNew() {
  const button = await screen.findByRole("button", { name: "New Original" });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
}

const fill = (label: RegExp | string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("Originals admin", () => {
  it("writes, previews, publishes, corrects and unpublishes an Original", async () => {
    const backend = fakeBackend();
    renderAt("/v2/editorial/originals");
    await startNew();
    fill("Type", "theatre_daily");
    fill("City", "pune");
    fill("Headline", "Playing in Pune today: three new films and one big re-release");
    fill("Summary", "Three new films open in Pune today.");
    fill("Article body", "## New today\n\n- Mountain Film\n- Lake Series");
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Draft saved.")).toBeInTheDocument();
    const created = backend.calls.find(
      (c) => c.method === "POST" && c.path === "/api/v2/editorial/originals",
    )!;
    expect(created.csrf).toBe("fixture");
    expect(created.body).toMatchObject({
      originalType: "theatre_daily",
      city: "pune",
      language: "Telugu",
      destinations: [],
    });

    fireEvent.click(screen.getByRole("tab", { name: "preview" }));
    const preview = screen.getByTestId("original-preview");
    expect(
      within(preview).getByRole("heading", { level: 2, name: "New today" }),
    ).toBeInTheDocument();
    expect(within(preview).getAllByRole("listitem")).toHaveLength(2);
    expect(within(preview).getByTestId("original-badge")).toHaveTextContent("ReelCast Original");

    fireEvent.click(screen.getByRole("button", { name: "Publish on ReelCast only" }));
    expect(await screen.findByText("Published on ReelCast.")).toBeInTheDocument();
    expect(
      backend.calls.some(
        (c) => c.path.endsWith("/publish") && (c.body as { revision: number }).revision === 1,
      ),
    ).toBe(true);
    expect(await screen.findByRole("tab", { name: /Published 1/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    fireEvent.click(screen.getByRole("tab", { name: "write" }));
    expect(screen.queryByText("Social destinations")).toBeNull();
    fill("Headline", "Playing in Pune today: three new films and a big weekend re-release");
    fireEvent.click(screen.getByRole("button", { name: "Save correction" }));
    expect(await screen.findByText(/nothing new was posted to social/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Unpublish" }));
    expect(await screen.findByText(/no longer appears on the site/)).toBeInTheDocument();
    expect(backend.rows[0]!.hidden).toBe(true);
    fireEvent.click(await screen.findByRole("button", { name: "Restore" }));
    expect(await screen.findByText("Restored on the site.")).toBeInTheDocument();
  });

  it("will not publish unsaved changes", async () => {
    fakeBackend();
    renderAt("/v2/editorial/originals");
    await startNew();
    fill("Headline", "A draft headline that is long enough to save in the editor");
    fill("Summary", "Summary.");
    fill("Article body", "Body.");
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await screen.findByText("Draft saved.");
    fill("Summary", "Changed summary.");
    expect(screen.getByRole("button", { name: "Publish on ReelCast only" })).toBeDisabled();
    expect(screen.getByText("Save before publishing.")).toBeInTheDocument();
  });

  it("uploads images with alt text and makes another the cover", async () => {
    const backend = fakeBackend();
    renderAt("/v2/editorial/originals");
    await startNew();
    fill("Headline", "A draft headline that is long enough to save in the editor");
    fill("Summary", "Summary.");
    fill("Article body", "Body.");
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await screen.findByText("Draft saved.");
    const file = (name: string) =>
      new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], name, { type: "image/png" });
    for (const alt of ["First still", "Second still"]) {
      fireEvent.change(screen.getByLabelText("Image file"), {
        target: { files: [file(alt + ".png")] },
      });
      fill("Alt text", alt);
      fireEvent.click(screen.getByRole("button", { name: "Add image" }));
      await screen.findByText(alt);
    }
    expect(screen.getByText("2 / 10 · the cover shows on cards and shares")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Make image 2 the cover" }));
    await waitFor(() =>
      expect(backend.rows[0]!.media.find((m) => m.cover)?.alt).toBe("Second still"),
    );
    expect(
      backend.calls
        .filter((c) => c.path.endsWith("/media") && c.method === "POST")
        .every((c) => c.csrf === "fixture"),
    ).toBe(true);
  });

  it("writes a weekly guide with Claude, shows what to check, and can rewrite it", async () => {
    const backend = fakeBackend(true, {
      claude: true,
      warnings: ['house style: avoid "must-watch"'],
    });
    renderAt("/v2/editorial/originals");
    const panel = await screen.findByRole("region", { name: "Write with Claude" });
    fireEvent.change(within(panel).getByLabelText("Guide language"), {
      target: { value: "Tamil" },
    });
    fireEvent.change(within(panel).getByLabelText("Week"), { target: { value: "2026-12-17" } });
    expect(within(panel).getByText("Monday 2026-12-14 to Sunday 2026-12-20")).toBeInTheDocument();
    const write = within(panel).getByRole("button", { name: "Write draft" });
    await waitFor(() => expect(write).toBeEnabled());
    fireEvent.click(write);
    await waitFor(
      () =>
        expect(screen.getByLabelText("Headline")).toHaveValue(
          "This week on OTT in Tamil: 2026-12-14 to 2026-12-20, with two titles",
        ),
      { timeout: 5000 },
    );
    const sent = backend.calls.find((c) => c.path.endsWith("/generate"))!;
    expect(sent.body).toEqual({
      originalType: "ott_weekly",
      language: "Tamil",
      from: "2026-12-14",
      to: "2026-12-20",
    });
    expect(sent.csrf).toBe("fixture");
    expect(within(panel).getByRole("status")).toHaveTextContent("Draft ready, with 1 warning(s).");
    const note = screen.getByRole("note", { name: "Things to check" });
    expect(note).toHaveTextContent('house style: avoid "must-watch"');
    expect(screen.getByText(/Claude draft · 1 to check/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Rewrite with fresh facts" }));
    await waitFor(
      () => expect(screen.getByLabelText("Article body")).toHaveValue("A fresh intro."),
      {
        timeout: 5000,
      },
    );
    expect(backend.calls.some((c) => c.path.endsWith("/regenerate") && c.method === "POST")).toBe(
      true,
    );
  }, 15000);

  it("turns an idea into a draft, a generation, a snooze or a dismissal", async () => {
    const backend = fakeBackend(true, { claude: true, warnings: [] }, [
      {
        key: "ott_weekly:telugu:2026-12-14",
        kind: "ott_weekly",
        title: "Weekly OTT guide in Telugu, this week",
        detail: "3 titles with confirmed dates between 2026-12-14 and 2026-12-20.",
        score: 69,
        covered: false,
        items: [],
        action: {
          type: "generate",
          input: {
            originalType: "ott_weekly",
            language: "Telugu",
            from: "2026-12-14",
            to: "2026-12-20",
          },
        },
      },
      {
        key: "buzz:star film",
        kind: "buzz",
        title: "Star Film is in the news",
        detail: "3 sources, 3 stories in the last three days.",
        score: 54,
        covered: false,
        items: [],
        action: { type: "compose", originalType: "explainer", language: null, title: "Star Film" },
      },
      {
        key: "release_changes:2026-12-14",
        kind: "release_changes",
        title: "2 theatrical release dates moved this week",
        detail: "1 postponed, 1 brought forward.",
        score: 48,
        covered: true,
        items: [],
        action: {
          type: "compose",
          originalType: "release_changes",
          language: null,
          title: "Dates",
        },
      },
    ]);
    renderAt("/v2/editorial/originals");
    const ideas = await screen.findByRole("region", { name: "Ideas" });
    const buzz = await within(ideas).findByRole("listitem", { name: "Star Film is in the news" });
    expect(
      within(ideas).getByRole("listitem", { name: /dates moved this week/ }),
    ).toHaveTextContent("Already covered");

    const start = within(buzz).getByRole("button", { name: "Start draft" });
    await waitFor(() => expect(start).toBeEnabled());
    fireEvent.click(start);
    expect(screen.getByLabelText("Headline")).toHaveValue("Star Film");
    // explainer is not in this server's type list, so the draft falls back to a feature.
    expect(screen.getByLabelText("Type")).toHaveValue("feature");

    fireEvent.click(within(buzz).getByRole("button", { name: "Snooze a week" }));
    await waitFor(() =>
      expect(
        within(ideas).queryByRole("listitem", { name: "Star Film is in the news" }),
      ).toBeNull(),
    );
    expect(backend.calls.find((c) => c.path.endsWith("/ideas/hide"))!.body).toEqual({
      key: "buzz:star film",
      days: 7,
    });
    fireEvent.click(await within(ideas).findByRole("button", { name: "Show 1 hidden" }));
    await within(ideas).findByRole("listitem", { name: "Star Film is in the news" });

    const weekly = within(ideas).getByRole("listitem", { name: /Weekly OTT guide in Telugu/ });
    fireEvent.click(within(weekly).getByRole("button", { name: "Write draft" }));
    await waitFor(() =>
      expect(backend.calls.find((c) => c.path.endsWith("/generate"))?.body).toEqual({
        originalType: "ott_weekly",
        language: "Telugu",
        from: "2026-12-14",
        to: "2026-12-20",
      }),
    );
  });

  it("lists missed automatic runs and retries one", async () => {
    const backend = fakeBackend(
      true,
      undefined,
      [],
      [
        {
          id: "12",
          originalType: "ott_weekly",
          periodKey: "2027-01-04",
          scope: "telugu",
          status: "failed",
          scheduledFor: "2027-01-04T03:30:00Z",
          attempts: 1,
          reason: "Missed its time (the server was busy or down). Retry to run it now.",
          draftId: null,
          articleId: null,
        },
        {
          id: "13",
          originalType: "ott_weekly",
          periodKey: "2027-01-04",
          scope: "tamil",
          status: "published",
          scheduledFor: "2027-01-04T04:30:00Z",
          attempts: 1,
          reason: null,
          draftId: null,
          articleId: null,
        },
      ],
    );
    renderAt("/v2/editorial/originals");
    const section = await screen.findByRole("region", { name: "Automatic runs" });
    const telugu = await within(section).findByRole("listitem", { name: "telugu 2027-01-04" });
    expect(telugu).toHaveTextContent("Missed");
    expect(telugu).toHaveTextContent("Mon, 4 Jan, 09:00");
    expect(within(section).queryByRole("listitem", { name: "tamil 2027-01-04" })).toBeNull();
    fireEvent.click(within(section).getByRole("button", { name: "Show all runs" }));
    expect(
      await within(section).findByRole("listitem", { name: "tamil 2027-01-04" }),
    ).toHaveTextContent("Published");
    fireEvent.click(within(section).getByRole("button", { name: "Show missed only" }));
    const again = await within(section).findByRole("listitem", { name: "telugu 2027-01-04" });
    fireEvent.click(within(again).getByRole("button", { name: "Retry" }));
    expect(
      await within(section).findByText("Queued. It runs within a minute."),
    ).toBeInTheDocument();
    expect(backend.calls.find((c) => c.path.endsWith("/runs/12/retry"))?.csrf).toBe("fixture");
    expect(await within(section).findByText("Nothing missed.")).toBeInTheDocument();
  });

  it("writes a theatre guide for a city, and the box office for the latest chart day", async () => {
    const backend = fakeBackend(true, { claude: true, warnings: [] });
    renderAt("/v2/editorial/originals");
    const panel = await screen.findByRole("region", { name: "Write with Claude" });
    fireEvent.change(within(panel).getByLabelText("Guide to write"), {
      target: { value: "theatre_weekly" },
    });
    expect(within(panel).queryByLabelText("Guide language")).toBeNull();
    fireEvent.change(within(panel).getByLabelText("Guide city"), { target: { value: "pune" } });
    fireEvent.change(within(panel).getByLabelText("Week"), { target: { value: "2026-12-21" } });
    expect(within(panel).getByText("Friday 2026-12-18 to Thursday 2026-12-24")).toBeInTheDocument();
    const write = within(panel).getByRole("button", { name: "Write draft" });
    await waitFor(() => expect(write).toBeEnabled());
    fireEvent.click(write);
    await waitFor(() =>
      expect(backend.calls.find((c) => c.path.endsWith("/generate"))?.body).toEqual({
        originalType: "theatre_weekly",
        city: "pune",
        from: "2026-12-18",
        to: "2026-12-24",
      }),
    );
    await waitFor(() => expect(write).toBeEnabled(), { timeout: 5000 });

    fireEvent.change(within(panel).getByLabelText("Guide to write"), {
      target: { value: "box_office_daily" },
    });
    expect(within(panel).queryByLabelText("Day")).toBeNull();
    expect(
      within(panel).getByText("Uses the latest day on the box office chart"),
    ).toBeInTheDocument();
    fireEvent.click(write);
    await waitFor(() =>
      expect(backend.calls.filter((c) => c.path.endsWith("/generate")).at(-1)?.body).toMatchObject({
        originalType: "box_office_daily",
      }),
    );
  }, 15000);

  it("approves, swaps, captions and skips the planned poll posts", async () => {
    const backend = fakeBackend(
      true,
      undefined,
      [],
      [],
      [
        pollPost("1", {}),
        pollPost("2", {
          slot: "story",
          slotAt: "2099-12-21T14:30:00Z",
          kind: "story",
          format: "story",
          destinations: ["facebook", "instagram"],
        }),
        pollPost("3", {
          slot: "night",
          slotAt: "2099-12-21T16:00:00Z",
          polls: ["oscars99-original-song"],
        }),
      ],
    );
    renderAt("/v2/editorial/originals");
    const section = await screen.findByRole("region", { name: "Poll posts" });
    expect(
      within(section).getByText(
        "Posting is switched off on the server. Plans and approvals still work.",
      ),
    ).toBeInTheDocument();
    const evening = await within(section).findByRole("listitem", { name: "18:00 Poll" });
    expect(evening).toHaveTextContent("Best Director, 84th Golden Globes");
    expect(evening).toHaveTextContent("Waiting for approval");
    expect(within(evening).getByText("Threads")).toBeInTheDocument();
    const story = within(section).getByRole("listitem", { name: "20:00 Story" });
    expect(within(story).queryByText("Threads")).toBeNull();
    expect(within(story).queryByRole("button", { name: "Edit" })).toBeNull();

    fireEvent.click(within(evening).getByRole("button", { name: "Edit" }));
    fireEvent.change(within(evening).getByLabelText("Poll"), {
      target: { value: "gg84-best-screenplay" },
    });
    expect(within(evening).getByText(/moves the story with it/)).toBeInTheDocument();
    expect(within(evening).queryByRole("option", { name: /Original Song/ })).toBeNull();
    fireEvent.change(within(evening).getByLabelText(/Threads caption/), {
      target: { value: "x".repeat(501) },
    });
    expect(within(evening).getByRole("alert")).toHaveTextContent(
      "Threads takes up to 500 characters.",
    );
    expect(within(evening).getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.change(within(evening).getByLabelText(/Threads caption/), {
      target: { value: "Who wins?" },
    });
    fireEvent.click(within(evening).getByRole("button", { name: "Save" }));
    expect(await within(section).findByText("Saved.")).toBeInTheDocument();
    const saved = backend.calls.find((c) => c.path.endsWith("/poll-posts/1") && c.method === "PUT");
    expect(saved?.body).toEqual({
      poll: "gg84-best-screenplay",
      captions: { threads: "Who wins?" },
    });
    expect(saved?.csrf).toBe("fixture");
    expect(
      await within(section).findByText("Best Screenplay, 84th Golden Globes"),
    ).toBeInTheDocument();

    fireEvent.click(within(section).getByRole("button", { name: "Approve the day" }));
    expect(await within(section).findByText(/Approved the posts for/)).toBeInTheDocument();
    expect(backend.calls.find((c) => c.path.endsWith("/poll-posts/approve"))?.body).toEqual({
      date: "2099-12-21",
    });
    const night = await within(section).findByRole("listitem", { name: "21:30 Poll" });
    await waitFor(() => expect(night).toHaveTextContent("Approved"));
    fireEvent.click(within(night).getByRole("button", { name: "Skip" }));
    expect(await within(section).findByText("Skipped.")).toBeInTheDocument();
    await waitFor(() =>
      expect(within(section).queryByRole("listitem", { name: "21:30 Poll" })).toBeNull(),
    );
  });

  it("shows what went out on each platform and pauses posting", async () => {
    const backend = fakeBackend(
      true,
      undefined,
      [],
      [],
      [
        pollPost("7", {
          postDate: "2026-12-20",
          slotAt: "2026-12-20T12:30:00Z",
          status: "partly_posted",
          imageUrls: ["https://media.example/polls/a.jpg"],
          deliveries: [
            {
              id: "41",
              destination: "facebook",
              status: "sent",
              postUrl: "https://www.facebook.com/1/posts/2",
              lastError: null,
              sentAt: "2026-12-20T12:30:05Z",
              version: "1:0",
            },
            {
              id: "42",
              destination: "instagram",
              status: "failed",
              postUrl: null,
              lastError: "Publish attempt interrupted; outcome unknown",
              sentAt: null,
              version: "1:0",
            },
            {
              id: "43",
              destination: "threads",
              status: "sent",
              postUrl: null,
              lastError: null,
              sentAt: "2026-12-20T12:30:06Z",
              version: "1:0",
            },
          ],
        }),
      ],
    );
    renderAt("/v2/editorial/originals");
    const section = await screen.findByRole("region", { name: "Poll posts" });
    expect(await within(section).findByText(/Nothing planned/)).toBeInTheDocument();
    fireEvent.click(within(section).getByRole("button", { name: "Show the last two weeks (1)" }));
    const history = within(section).getByRole("list", { name: "Poll post history" });
    const row = within(history).getByRole("listitem", { name: "18:00 Poll" });
    expect(row).toHaveTextContent("Partly posted");
    expect(within(row).getByRole("link", { name: "Facebook: posted" })).toHaveAttribute(
      "href",
      "https://www.facebook.com/1/posts/2",
    );
    expect(within(row).getByRole("link", { name: "Instagram: failed, inspect" })).toHaveAttribute(
      "href",
      "/v2/publishing/deliveries/42",
    );
    expect(within(row).getByText("Threads: posted")).toBeInTheDocument();
    expect(within(row).queryByRole("button", { name: "Skip" })).toBeNull();

    fireEvent.click(within(section).getByRole("button", { name: "Pause posting" }));
    expect(await within(section).findByText("Poll posts paused.")).toBeInTheDocument();
    expect(backend.calls.find((c) => c.path.endsWith("/poll-posts/pause"))?.body).toEqual({
      paused: true,
    });
    expect(
      await within(section).findByRole("button", { name: "Resume posting" }),
    ).toBeInTheDocument();
  });

  it("shows the morning report above the automatic runs", async () => {
    fakeBackend(true, undefined, [], []);
    renderAt("/v2/editorial/originals");
    const report = await screen.findByLabelText("Morning report");
    expect(report).toHaveTextContent(
      "Yesterday: 1 published, 1 held for review, 2 skipped, 1 missed. Claude: 3 of 5 a day.",
    );
    expect(report).toHaveTextContent(
      "08:00 Daily OTT, Telugu · 12:00 Daily theatre, Visakhapatnam",
    );
    expect(within(report).getByRole("button", { name: "Held guide" })).toBeInTheDocument();
  });

  it("says when Claude writing is off", async () => {
    fakeBackend(true, { claude: false, warnings: [] });
    renderAt("/v2/editorial/originals");
    expect(await screen.findByText(/Claude writing is off on the server/)).toBeInTheDocument();
    expect(screen.getByText(/A plain facts-only intro/)).toBeInTheDocument();
  });

  it("explains when Originals are switched off and blocks saving", async () => {
    fakeBackend(false);
    renderAt("/v2/editorial/originals");
    expect(await screen.findByText(/switched off on the server/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New Original" })).toBeDisabled();
    expect(screen.queryByLabelText("Headline")).toBeNull();
  });
});

describe("Originals admin rules", () => {
  it("builds each generate request from its type, scope and day", () => {
    const scope = { language: "Telugu", city: "vizag" };
    expect(generateBody("ott_weekly", scope, "2026-12-17")).toEqual({
      originalType: "ott_weekly",
      language: "Telugu",
      from: "2026-12-14",
      to: "2026-12-20",
    });
    expect(generateBody("ott_daily", scope, "2026-12-17")).toEqual({
      originalType: "ott_daily",
      language: "Telugu",
      from: "2026-12-17",
      to: "2026-12-17",
    });
    expect(generateBody("theatre_daily", scope, "2026-12-17")).toEqual({
      originalType: "theatre_daily",
      city: "vizag",
      from: "2026-12-17",
      to: "2026-12-17",
    });
    expect(
      generateBody("ott_weekly_movies", { ...scope, language: "Korean" }, "2026-12-21"),
    ).toEqual({
      originalType: "ott_weekly_movies",
      language: "Korean",
      from: "2026-12-18",
      to: "2026-12-24",
    });
    expect(generateBody("ott_weekly_series", scope, "2026-12-17")).toEqual({
      originalType: "ott_weekly_series",
      language: "Telugu",
      from: "2026-12-14",
      to: "2026-12-20",
    });
    expect(generateBody("ott_weekly_series", { language: "", city: "" }, "2026-12-17")).toBeNull();
    expect(generateBody("theatre_weekly", { language: "", city: "" }, "2026-12-17")).toBeNull();
    expect(generateBody("box_office_daily", scope, "")).toBeNull();
    expect(theatreWeekOf("2026-12-18")).toEqual({ from: "2026-12-18", to: "2026-12-24" });
    expect(theatreWeekOf("2026-12-24")).toEqual({ from: "2026-12-18", to: "2026-12-24" });
    expect(cityLabel("vizag")).toBe("Visakhapatnam");
    expect(cityLabel("delhi")).toBe("Delhi NCR");
    expect(cityLabel("new-town")).toBe("New Town");
    expect(runLabel("box_office_daily", "")).toBe("Box office");
    expect(runLabel("theatre_weekly", "kochi")).toBe("Weekly theatre, Kochi");
    expect(runLabel("ott_weekly_movies", "korean")).toBe("Weekly OTT movies, Korean");
  });

  it("works out the Monday to Sunday week and today in India", () => {
    expect(weekOf("2026-12-14")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(weekOf("2026-12-20")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(weekOf("2026-12-31")).toEqual({ from: "2026-12-28", to: "2027-01-03" });
    expect(todayInIndia(new Date("2026-12-16T19:00:00Z"))).toBe("2026-12-17");
    expect(todayInIndia(new Date("2026-12-16T18:00:00Z"))).toBe("2026-12-16");
  });

  it("explains each job state in plain words", () => {
    const job = { id: "1", draftId: null, reason: null, tries: 0 };
    expect(jobMessage({ ...job, state: "queued" })).toMatch(/Queued/);
    expect(jobMessage({ ...job, state: "queued", tries: 1 })).toMatch(/could not be reached/);
    expect(jobMessage({ ...job, state: "done" })).toBe("Draft ready. Read it before publishing.");
    expect(jobMessage({ ...job, state: "limited" })).toMatch(/facts-only intro/);
    expect(jobMessage({ ...job, state: "failed", reason: "No Telugu titles." })).toBe(
      "No Telugu titles.",
    );
  });

  it("flags headlines outside 60 to 90 characters, long summaries and the internal name", () => {
    expect(fieldHints({ title: "Short", summary: "" })).toEqual([
      "Headline is 5 characters; aim for 60 to 90.",
    ]);
    expect(fieldHints({ title: "x".repeat(75), summary: "y".repeat(310) })).toEqual([
      "Summary should be under 300 characters.",
    ]);
    expect(fieldHints({ title: "x".repeat(75), summary: "A FeaturePlus story" })).toContain(
      "Remove the internal word FeaturePlus.",
    );
    expect(fieldHints({ title: "", summary: "" })).toEqual([]);
  });

  it("checks an image before it is sent", () => {
    const png = { type: "image/png", size: 1000 };
    expect(imageProblem(png, "Still", 0)).toBeNull();
    expect(imageProblem(null, "Still", 0)).toBe("Choose an image.");
    expect(imageProblem({ type: "image/gif", size: 10 }, "Still", 0)).toBe(
      "Use a JPEG, PNG or WebP image.",
    );
    expect(imageProblem({ type: "image/png", size: 5 * 1024 * 1024 + 1 }, "Still", 0)).toBe(
      "Images must be 5 MB or smaller.",
    );
    expect(imageProblem(png, "  ", 0)).toBe("Describe the image in the alt text.");
    expect(imageProblem(png, "Still", 10)).toBe("An Original can have at most 10 images.");
  });
});
