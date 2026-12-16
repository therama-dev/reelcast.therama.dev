import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fieldHints, imageProblem } from "./OriginalsAdmin";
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
function fakeBackend(enabled = true) {
  const rows: Row[] = [];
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
      });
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

  it("explains when Originals are switched off and blocks saving", async () => {
    fakeBackend(false);
    renderAt("/v2/editorial/originals");
    expect(await screen.findByText(/switched off on the server/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New Original" })).toBeDisabled();
    expect(screen.queryByLabelText("Headline")).toBeNull();
  });
});

describe("Originals admin rules", () => {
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
