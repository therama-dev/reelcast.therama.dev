import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ConnectivityPanel } from "./ConnectivityPanel";

afterEach(() => vi.unstubAllGlobals());

it("isolates a failed link and allows inspecting and filtering the adjacent healthy link", async () => {
  const base = {
    group: "Article intake", kind: "Service check", checkedAt: "2026-12-10T09:00:00Z",
    lastSuccessAt: "2026-12-10T08:59:30Z", intervalSeconds: 30, latencyMs: 7,
  };
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
    updatedAt: base.checkedAt, refreshSeconds: 10, edges: [
      { ...base, id: "sender", from: "Huginn", to: "Private ingest gateway", status: "down", detail: "Check timed out" },
      { ...base, id: "gateway", from: "Private ingest gateway", to: "Ingest API", status: "healthy", detail: "Expected HTTP 401" },
    ],
  }))));
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><ConnectivityPanel /></QueryClientProvider>);

  expect(await screen.findByText("Check timed out")).toBeVisible();
  expect(screen.getByText("Private ingest gateway → Ingest API is healthy")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Private ingest gateway to Ingest API, Healthy" }));
  expect(screen.getByText("Expected HTTP 401")).toBeVisible();

  fireEvent.change(screen.getByRole("combobox", { name: "Connection status" }), { target: { value: "issues" } });
  expect(screen.getByText("Check timed out")).toBeVisible();
  expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(2);

  fireEvent.change(screen.getByRole("searchbox", { name: "Search services" }), { target: { value: "Redis" } });
  expect(screen.getByText("No connections match these filters.")).toBeVisible();
});

it("shows the worker heartbeat separately and lists quiet and failed per-feed polls", async () => {
  const checkedAt = "2026-12-10T09:00:00Z";
  const base = {
    group: "Article intake", checkedAt, lastSuccessAt: checkedAt, intervalSeconds: 60, latencyMs: null,
  };
  const poll = { kind: "RSS", lastAttemptAt: checkedAt, lastSuccessAt: checkedAt,
    nextPollAt: checkedAt, lastEventAt: null, intervalSeconds: 1800 };
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
    updatedAt: checkedAt, refreshSeconds: 10, edges: [
      { ...base, id: "feeds", from: "RSS and YouTube", to: "Huginn", status: "degraded",
        kind: "Huginn poll results", detail: "1 healthy · 1 failed" },
      { ...base, id: "huginn", from: "Huginn", to: "Private ingest gateway", status: "healthy",
        kind: "Worker heartbeat", detail: "The Huginn worker received HTTP 200 from the private gateway" },
    ],
    feedPolls: [
      { ...poll, id: 1, name: "Quiet source", status: "healthy", items: 0, error: null },
      { ...poll, id: 2, name: "Failed source", status: "down", items: null, error: "Upstream returned HTTP 403" },
    ],
  }))));
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><ConnectivityPanel /></QueryClientProvider>);

  const table = await screen.findByRole("table", { name: "Huginn feed poll results" });
  expect(within(table).getByText("0 new items")).toBeVisible();
  expect(within(table).getByText("Upstream returned HTTP 403")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Huginn to Private ingest gateway, Healthy" }));
  expect(screen.getByText("The Huginn worker received HTTP 200 from the private gateway")).toBeVisible();
});

it("opens per-connection information from the map and details table without changing selection", async () => {
  const base = {
    group: "Article intake", checkedAt: null, lastSuccessAt: null, intervalSeconds: null, latencyMs: null,
  };
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
    updatedAt: "2026-12-10T09:00:00Z", refreshSeconds: 10, edges: [
      { ...base, id: "huginn", from: "Huginn", to: "Private ingest gateway", status: "healthy",
        kind: "Worker heartbeat", detail: "Heartbeat received" },
      { ...base, id: "admin-tunnel", from: "Cloudflare Access", to: "Admin UI",
        status: "unverified", kind: "Topology", detail: "Mapped route" },
    ],
  }))));
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><ConnectivityPanel /></QueryClientProvider>);

  const table = await screen.findByRole("table");
  fireEvent.click(within(table).getByRole("button", { name: "About Huginn to Private ingest gateway" }));
  const workerInfo = await screen.findByRole("dialog", { name: "Huginn → Private ingest gateway" });
  expect(within(workerInfo).getByText(/requests a read-only gateway health route every minute/)).toBeVisible();
  expect(within(table).getByRole("button", { name: /Cloudflare Access → Admin UI/ })).toHaveAttribute("aria-pressed", "true");
  fireEvent.keyDown(workerInfo, { key: "Escape" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  fireEvent.click(within(table).getByRole("button", { name: "About Cloudflare Access to Admin UI" }));
  const tunnelInfo = await screen.findByRole("dialog", { name: "Cloudflare Access → Admin UI" });
  expect(within(tunnelInfo).getByText(/A successful remote sign-in verifies the full route/)).toBeVisible();
  fireEvent.keyDown(tunnelInfo, { key: "Escape" });
  expect(screen.getAllByRole("button", { name: "About Huginn to Private ingest gateway" })).toHaveLength(2);
});
