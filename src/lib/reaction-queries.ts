import type { QueryClient } from "@tanstack/react-query";
import {
  publicReactions,
  reactionBatch,
  reactionSummary,
  type PublicReaction,
  type Reaction,
  type ReactionSummary,
  type ReactionSurface,
} from "@/lib/reactions";

type Selection = { reaction: Reaction | null; surface: ReactionSurface };
type View = { summary: ReactionSummary; saving?: boolean; retry?: Selection };
type Pending = { confirmed: ReactionSummary; desired: Selection };

const endpoint = "/api/reactions";
const key = (id: string) => ["post-reactions", id] as const;
const pendingByClient = new WeakMap<QueryClient, Map<string, Pending>>();

function queueFor(client: QueryClient) {
  let queue = pendingByClient.get(client);
  if (!queue) {
    queue = new Map<string, Pending>();
    pendingByClient.set(client, queue);
  }
  return queue;
}

function request(body: object) {
  return fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
}

type BatchListener = {
  resolve: (summary: ReactionSummary | null) => void;
  reject: (error: unknown) => void;
};
const waiting = new Map<string, BatchListener[]>();
let batchTimer: ReturnType<typeof setTimeout> | undefined;
let disabledUntil = 0;

async function flush() {
  batchTimer = undefined;
  const ids = [...waiting.keys()].slice(0, 50);
  const listeners = ids.map((id) => {
    const batch = waiting.get(id) ?? [];
    waiting.delete(id);
    return [id, batch] as const;
  });
  if (waiting.size) batchTimer = setTimeout(() => void flush(), 20);

  try {
    const response = await request({ operation: "summary", ids });
    if (response.status === 404) disabledUntil = Date.now() + 60_000;
    if (response.status !== 404 && !response.ok) throw new Error("Could not load reactions.");
    const summaries = response.ok ? reactionBatch.parse(await response.json()).data : [];
    const byId = new Map(summaries.map((summary) => [summary.id, summary]));
    listeners.forEach(([id, list]) => {
      list.forEach(({ resolve }) => resolve(byId.get(id) ?? null));
    });
  } catch (error) {
    listeners.forEach(([, list]) => list.forEach(({ reject }) => reject(error)));
  }
}

function read(id: string) {
  if (Date.now() < disabledUntil) return Promise.resolve(null);
  return new Promise<ReactionSummary | null>((resolve, reject) => {
    const listeners = waiting.get(id) ?? [];
    listeners.push({ resolve, reject });
    waiting.set(id, listeners);
    batchTimer ??= setTimeout(() => void flush(), 20);
  });
}

export function reactionQuery(client: QueryClient, id: string) {
  return {
    queryKey: key(id),
    queryFn: async (): Promise<View | null> => {
      const summary = await read(id);
      if (queueFor(client).has(id)) return client.getQueryData<View>(key(id)) ?? null;
      return summary ? { summary } : null;
    },
    staleTime: 30_000,
    retry: 1,
  } as const;
}

let sessionRequest: Promise<void> | undefined;
let hasSession = false;

function ensureSession() {
  if (hasSession) return Promise.resolve();
  const establish = async () => {
    const response = await request({ operation: "session" });
    if (!response.ok) throw new Error("Could not start a reaction session.");
    hasSession = true;
  };

  sessionRequest ??= (async () => {
    if (navigator.locks) await navigator.locks.request("reelcast-reaction-session", establish);
    else await establish();
  })().finally(() => {
    sessionRequest = undefined;
  });
  return sessionRequest;
}

async function write(id: string, selection: Selection) {
  await ensureSession();
  const payload = { operation: "save", id, ...selection };
  let response = await request(payload);
  if (response.status === 409) {
    hasSession = false;
    await ensureSession();
    response = await request(payload);
  }
  if (!response.ok) throw new Error("Could not save reaction.");
  return reactionSummary.parse(await response.json());
}

function isPublic(reaction: Reaction | null): reaction is PublicReaction {
  return reaction !== null && reaction !== "dislike";
}

export function previewReaction(
  summary: ReactionSummary,
  choice: Reaction | null,
): ReactionSummary {
  if (summary.myReaction === choice) return summary;
  const counts = { ...summary.counts };
  if (isPublic(summary.myReaction))
    counts[summary.myReaction] = Math.max(0, counts[summary.myReaction] - 1);
  if (isPublic(choice)) counts[choice]++;
  return {
    ...summary,
    myReaction: choice,
    counts,
    total: publicReactions.reduce((total, type) => total + counts[type], 0),
  };
}

async function persist(client: QueryClient, id: string, pending: Pending) {
  const queue = queueFor(client);
  for (;;) {
    const sent = pending.desired;
    try {
      pending.confirmed = await write(id, sent);
    } catch {
      // A timeout can happen after commit, so reconcile before offering a retry.
      pending.confirmed = (await read(id).catch(() => null)) ?? pending.confirmed;
      if (pending.desired !== sent) continue;
      queue.delete(id);
      const retry = pending.confirmed.myReaction === sent.reaction ? undefined : sent;
      client.setQueryData<View>(key(id), { summary: pending.confirmed, ...(retry && { retry }) });
      return;
    }
    if (pending.desired === sent || pending.confirmed.myReaction === pending.desired.reaction) {
      queue.delete(id);
      client.setQueryData<View>(key(id), { summary: pending.confirmed });
      return;
    }
    client.setQueryData<View>(key(id), {
      summary: previewReaction(pending.confirmed, pending.desired.reaction),
      saving: true,
    });
  }
}

export function chooseReaction(client: QueryClient, id: string, selection: Selection) {
  const view = client.getQueryData<View | null>(key(id));
  if (!view) return;
  const queue = queueFor(client);
  const existing = queue.get(id);
  const pending = existing ?? { confirmed: view.summary, desired: selection };
  pending.desired = selection;
  queue.set(id, pending);
  void client.cancelQueries({ queryKey: key(id), exact: true }, { revert: false });
  client.setQueryData<View>(key(id), {
    summary: previewReaction(pending.confirmed, selection.reaction),
    saving: true,
  });
  if (!existing) void persist(client, id, pending);
}

export function toggleLike(client: QueryClient, id: string, surface: ReactionSurface) {
  const current = client.getQueryData<View | null>(key(id));
  chooseReaction(client, id, { reaction: current?.summary.myReaction ? null : "like", surface });
}
