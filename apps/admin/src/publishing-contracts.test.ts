import { expect, it, vi, afterEach } from "vitest";
import { parseOperationsOrigin, parseOperationsSearch } from "./operations-types";
import {
  canAbortGeneration,
  platformDraft,
  istPresetLocal,
  scheduleUtc,
  type StudioJob,
  type Platform,
} from "./studio-platforms";

for (const platform of [
  "facebook",
  "instagram",
  "threads",
  "bluesky",
  "telegram",
  "slack",
  "discord",
  "reddit",
  "mastodon",
]) {
  it.each(["pending", "sending", "sent", "failed", "uncertain"])(
    "keeps " + platform + " %s delivery filters and removes run filters",
    (status) => {
      const filters = {
        platform,
        status,
        view: "deliveries",
        from: "2026-01-01",
        to: "2026-01-31",
      };
      expect(parseOperationsSearch({ ...filters, job: "ott", compare: "off" })).toEqual(filters);
      expect(parseOperationsOrigin({ ...filters, origin: "operations", job: "ott" })).toEqual({
        ...filters,
        origin: "operations",
      });
    },
  );
}
for (const job of ["ott", "theatrical"]) {
  it.each(["running", "success", "partial", "failed"])(
    "keeps " + job + " %s run filters only",
    (status) => {
      expect(
        parseOperationsSearch({ job, status, platform: "telegram", from: "2025-10-01" }),
      ).toEqual({ job, status });
    },
  );
  it.each(["0", "01", "-1", "1.1", " 1", "1e2", "12345678901234567890", 1, null])(
    "rejects " + job + " run ID %j",
    (runId) => {
      expect(parseOperationsOrigin({ origin: "run", runJob: job, runId })).toBeUndefined();
    },
  );
}
for (const status of ["queued", "running", "completed", "failed", "cancelled"]) {
  it.each(["pending", "archiving", "archived", "failed"])(
    "abort policy for " + status + " with archive %s",
    (archiveStatus) => {
      const allowed =
        status === "queued" ||
        status === "running" ||
        (status === "completed" && ["pending", "archiving"].includes(archiveStatus));
      expect(canAbortGeneration({ status, archiveStatus })).toBe(allowed);
    },
  );
}
const channels: Platform[] = [
  "telegram",
  "instagram",
  "facebook",
  "youtube",
  "threads",
  "slack",
  "discord",
  "mastodon",
  "bluesky",
];
const job = {
  title: "Story",
  shortArticleUrl: "https://example.org/a",
  telegram: { enabled: false },
} as StudioJob;
for (const channel of channels) {
  it(channel + " blocks publishing without an account", () => {
    expect(platformDraft(job, channel)).toMatchObject({
      blocked: "Publishing is unavailable for this account.",
    });
  });
  it(channel + " prioritizes missing short links", () => {
    expect(platformDraft({ ...job, shortArticleUrl: null }, channel).blocked).toBe(
      "The ReelCast short link is unavailable.",
    );
  });
  it(channel + " reports eligibility reason before account errors", () => {
    expect(
      platformDraft(
        {
          ...job,
          eligibility: {
            [channel]: {
              eligible: false,
              reason: "Too long",
              maxBytes: 1,
              minSeconds: 1,
              maxSeconds: 2,
            },
          },
        },
        channel,
      ).blocked,
    ).toBe("Too long");
  });
}
afterEach(() => {
  vi.useRealTimers();
});
it.each([
  ["2024-02-28T18:00Z", "2024-02-29T00:30", "2024-02-29T20:00", "2024-02-29T09:00"],
  ["2026-12-31T14:19Z", "2026-12-31T20:49", "2026-12-31T20:00", "2027-01-01T09:00"],
  ["2026-12-31T14:20Z", "2026-12-31T20:50", "2027-01-01T20:00", "2027-01-01T09:00"],
])("IST scheduling at %s", (now, hour, tonight, tomorrow) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(now));
  expect(istPresetLocal("1h")).toBe(hour);
  expect(istPresetLocal("tonight")).toBe(tonight);
  expect(istPresetLocal("tomorrow")).toBe(tomorrow);
  expect(scheduleUtc(hour)).toBe(new Date(Date.parse(now) + 3600000).toISOString());
});
