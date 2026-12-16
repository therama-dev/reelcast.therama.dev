import { test, expect } from "vitest";
import {
  totals,
  ticketLabel,
  matchesInvestigation,
  pending,
  feedback,
  type Investigation,
} from "./quality-ai";

test("accuracy weights reviewed investigations and excludes unrated results", () => {
  const day = {
    repo: "example/ui",
    day: "2026-12-16",
    total: 8,
    completed: 6,
    failed: 1,
    limited: 1,
    correct: 2,
    reviewed: 4,
    inputs: 100,
    outputs: 20,
    cost: "0.001",
    duration: 5,
  };
  expect(totals([day, { ...day, correct: 1, reviewed: 1 }])).toMatchObject({
    pending: 2,
    accuracy: "60%",
    cost: "$0.00200",
    inputs: 200,
    limited: 2,
  });
  expect(totals([])).toMatchObject({ accuracy: "—", cost: "—" });
  expect(totals([{ ...day, cost: null }]).cost).toBe("—");
});
test("investigation search and status handle ticket and coverage records", () => {
  const item = {
    repo: "test/ReelCast",
    branch: "master",
    sha: "abc123",
    subject: "Catalog",
    ticket: "4",
    analysis: null,
    state: "analyzing",
    accurate: null,
  } as Investigation;
  expect(ticketLabel("4")).toBe("OTT-0004");
  for (const q of ["master", "REELCAST", "ott-0004", "cat", "abc"])
    expect(matchesInvestigation(item, q)).toBe(true);
  expect(matchesInvestigation({ ...item, ticket: null }, "ott-0004")).toBe(false);
  expect(pending(item)).toBe(true);
  expect(pending({ ...item, state: "failed" })).toBe(false);
  expect(feedback(item)).toBe("Unrated");
  expect(feedback({ accurate: false })).toBe("Inaccurate");
});
