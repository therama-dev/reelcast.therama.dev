import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Vote } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AdminLink } from "./AdminLink";
import { api } from "./queries";

const path = "v2/editorial/originals/poll-posts";
export const pollPostsKey = ["admin", "originals", "poll-posts"] as const;

export type PollPostStatus =
  | "planned"
  | "approved"
  | "preparing"
  | "queued"
  | "posted"
  | "partly_posted"
  | "skipped"
  | "missed"
  | "failed";
export type PollPostDelivery = {
  id: string;
  destination: string;
  status: string;
  postUrl: string | null;
  lastError: string | null;
  sentAt: string | null;
  version: string;
};
export type PollPost = {
  id: string;
  postDate: string;
  slot: "evening" | "story" | "night" | "roundup";
  slotAt: string;
  kind: "poll" | "countdown" | "final_call" | "story" | "roundup";
  polls: string[];
  format: "feed" | "story" | "carousel";
  status: PollPostStatus;
  snapshot: "standings" | "ballot" | null;
  votesAtSnapshot: number | null;
  captions: Record<string, string>;
  captionEdited: boolean;
  imageUrls: string[];
  destinations: string[];
  approvedBy: string | null;
  reason: string | null;
  deliveries: PollPostDelivery[];
};
export type PollInfo = {
  award: string;
  event: string;
  category: string;
  section: string;
  closesAt: string;
  open: boolean;
};
export type PollPostsResponse = {
  upcoming: PollPost[];
  history: PollPost[];
  polls: Record<string, PollInfo>;
  settings: {
    enabled: boolean;
    approval: boolean;
    paused: boolean;
    destinations: string[];
    minVotes: number;
    endDate: string;
  };
};

const STATUS_LABELS: Record<PollPostStatus, string> = {
  planned: "Waiting for approval",
  approved: "Approved",
  preparing: "Preparing",
  queued: "Queued",
  posted: "Posted",
  partly_posted: "Partly posted",
  skipped: "Skipped",
  missed: "Missed",
  failed: "Failed",
};
const KIND_LABELS: Record<PollPost["kind"], string> = {
  poll: "Poll",
  countdown: "Countdown",
  final_call: "Final call",
  story: "Story",
  roundup: "Sunday roundup",
};
export const PLATFORM_NAMES: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  threads: "Threads",
};
/** The longest caption each platform takes. */
export const CAPTION_LIMITS: Record<string, number> = {
  facebook: 5000,
  instagram: 2200,
  threads: 500,
};
const DELIVERY_LABELS: Record<string, string> = {
  pending: "waiting",
  sending: "sending",
  sent: "posted",
  failed: "failed",
  skipped: "not sent",
};

/** "18:00" in India time. */
export function slotTime(iso: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}
/** "Mon 21 Dec" for a YYYY-MM-DD date. */
export function dayLabel(day: string) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(day + "T00:00:00Z"));
}
/** "Best Director, Golden Globes" when the poll is known, else its ID. */
export function pollName(id: string, polls: Record<string, PollInfo>) {
  const p = polls[id];
  return p ? `${p.category}, ${p.event}` : id;
}
/** Posts grouped by India date, in the order given. */
export function byDay(posts: PollPost[]) {
  const days = new Map<string, PollPost[]>();
  for (const post of posts) days.set(post.postDate, [...(days.get(post.postDate) ?? []), post]);
  return [...days.entries()];
}
/** What a caption edit can send: only platforms this post goes to, each within its limit. */
export function captionProblem(destination: string, text: string) {
  const limit = CAPTION_LIMITS[destination];
  return limit && text.length > limit
    ? `${PLATFORM_NAMES[destination] ?? destination} takes up to ${limit} characters.`
    : null;
}

function statusTone(status: PollPostStatus) {
  if (status === "failed" || status === "missed") return "bg-destructive/10 text-destructive";
  if (status === "planned" || status === "partly_posted")
    return "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100";
  if (status === "posted")
    return "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100";
  return "bg-secondary";
}

/** One platform: its name, and once sent, how its delivery went, with the post's link or the delivery to inspect. */
function PlatformChip({
  destination,
  delivery,
}: {
  destination: string;
  delivery?: PollPostDelivery;
}) {
  const name = PLATFORM_NAMES[destination] ?? destination;
  const text = delivery ? `${name}: ${DELIVERY_LABELS[delivery.status] ?? delivery.status}` : name;
  const tone =
    delivery?.status === "failed"
      ? "border-destructive/40 text-destructive"
      : delivery?.status === "sent"
        ? "border-emerald-500/40"
        : "";
  if (delivery?.status === "sent" && delivery.postUrl)
    return (
      <a
        href={delivery.postUrl}
        target="_blank"
        rel="noreferrer"
        className={
          "rounded-full border px-2 py-0.5 text-xs underline-offset-2 hover:underline " + tone
        }
      >
        {text}
      </a>
    );
  if (delivery?.status === "failed")
    return (
      <AdminLink
        to="/v2/publishing/deliveries/$id"
        params={{ id: delivery.id }}
        title={delivery.lastError ?? undefined}
        className={
          "rounded-full border px-2 py-0.5 text-xs underline-offset-2 hover:underline " + tone
        }
      >
        {text}, inspect
      </AdminLink>
    );
  return <span className={"rounded-full border px-2 py-0.5 text-xs " + tone}>{text}</span>;
}

function PostRow({
  post,
  polls,
  disabled,
  working,
  onApprove,
  onSkip,
  onSave,
  onRestore,
}: {
  post: PollPost;
  polls: Record<string, PollInfo>;
  disabled: boolean;
  working: boolean;
  onApprove: () => void;
  onSkip: () => void;
  onSave: (change: { poll?: string; captions?: Record<string, string> }) => Promise<boolean>;
  onRestore?: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [poll, setPoll] = useState(post.polls[0] ?? "");
  const [captions, setCaptions] = useState<Record<string, string>>({});
  const editable = post.status === "planned" || post.status === "approved";
  const canSwap = editable && post.format === "feed";
  const captionTargets = post.format === "story" ? [] : post.destinations;
  const current = post.polls[0] ? polls[post.polls[0]] : undefined;
  const choices = Object.entries(polls).filter(
    ([id, p]) => p.open && (!current || p.award === current.award) && id !== post.polls[0],
  );
  const problems = Object.entries(captions)
    .map(([d, t]) => captionProblem(d, t))
    .filter(Boolean);

  function open() {
    setPoll(post.polls[0] ?? "");
    setCaptions(Object.fromEntries(captionTargets.map((d) => [d, post.captions[d] ?? ""])));
    setEditing(true);
  }
  async function save() {
    const changed = Object.fromEntries(
      Object.entries(captions).filter(([d, t]) => t.trim() && t !== (post.captions[d] ?? "")),
    );
    const change = {
      ...(canSwap && poll && poll !== post.polls[0] ? { poll } : {}),
      ...(Object.keys(changed).length ? { captions: changed } : {}),
    };
    if (!change.poll && !change.captions) return setEditing(false);
    if (await onSave(change)) setEditing(false);
  }

  return (
    <li
      aria-label={`${slotTime(post.slotAt)} ${KIND_LABELS[post.kind]}`}
      className="space-y-2 p-3 text-sm"
    >
      <div className="flex flex-wrap items-start gap-3">
        {post.imageUrls[0] && (
          <img
            src={post.imageUrls[0]}
            alt=""
            loading="lazy"
            className={
              "shrink-0 rounded border object-cover " +
              (post.format === "story" ? "h-16 w-9" : "h-16 w-[52px]")
            }
          />
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="font-medium tabular-nums">{slotTime(post.slotAt)}</span>
            <span className="text-muted-foreground">{KIND_LABELS[post.kind]}</span>
            <span className={"rounded px-1.5 py-0.5 text-xs " + statusTone(post.status)}>
              {STATUS_LABELS[post.status]}
            </span>
            {post.captionEdited && (
              <span className="text-xs text-muted-foreground">Captions edited</span>
            )}
          </div>
          <p className="break-words">{post.polls.map((id) => pollName(id, polls)).join("; ")}</p>
          {post.reason && <p className="text-xs text-muted-foreground">{post.reason}</p>}
          <div className="flex flex-wrap gap-1.5">
            {post.destinations.map((d) => (
              <PlatformChip
                key={d}
                destination={d}
                delivery={post.deliveries.find((x) => x.destination === d)}
              />
            ))}
          </div>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          {post.status === "planned" && (
            <Button size="sm" disabled={disabled || working} onClick={onApprove}>
              Approve
            </Button>
          )}
          {onRestore && (
            <Button size="sm" variant="outline" disabled={disabled || working} onClick={onRestore}>
              Bring back
            </Button>
          )}
          {editable && (canSwap || captionTargets.length > 0) && !editing && (
            <Button size="sm" variant="outline" disabled={disabled || working} onClick={open}>
              Edit
            </Button>
          )}
          {editable && (
            <Button size="sm" variant="ghost" disabled={disabled || working} onClick={onSkip}>
              Skip
            </Button>
          )}
        </div>
      </div>
      {editing && (
        <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
          {canSwap && (
            <label className="block space-y-1">
              <span className="text-xs font-medium">Poll</span>
              <select
                className="w-full rounded-md border bg-background px-2 py-1.5 text-sm"
                value={poll}
                onChange={(e) => setPoll(e.target.value)}
              >
                {post.polls[0] && (
                  <option value={post.polls[0]}>{pollName(post.polls[0], polls)}</option>
                )}
                {choices.map(([id]) => (
                  <option key={id} value={id}>
                    {pollName(id, polls)}
                  </option>
                ))}
              </select>
              {poll !== post.polls[0] && (
                <span className="block text-xs text-muted-foreground">
                  A new poll drops any edited captions
                  {post.slot === "evening" ? " and moves the story with it" : ""}.
                </span>
              )}
            </label>
          )}
          {captionTargets.map((d) => (
            <label key={d} className="block space-y-1">
              <span className="flex justify-between text-xs">
                <span className="font-medium">{PLATFORM_NAMES[d] ?? d} caption</span>
                <span className="tabular-nums text-muted-foreground">
                  {(captions[d] ?? "").length} / {CAPTION_LIMITS[d]}
                </span>
              </span>
              <Textarea
                rows={3}
                value={captions[d] ?? ""}
                placeholder="Leave empty to use the written caption."
                onChange={(e) => setCaptions((c) => ({ ...c, [d]: e.target.value }))}
              />
            </label>
          ))}
          {problems.length > 0 && (
            <p role="alert" className="text-xs text-destructive">
              {problems.join(" ")}
            </p>
          )}
          <div className="flex gap-2">
            <Button size="sm" disabled={working || problems.length > 0} onClick={() => void save()}>
              {working ? "Saving…" : "Save"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

/** Daily poll posts: the week ahead to approve, swap, edit or skip, and the last two weeks of what went out. */
export function OriginalsPollPosts({ csrf, disabled }: { csrf: string; disabled: boolean }) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: pollPostsKey,
    queryFn: () => api<{ data: PollPostsResponse }>(path),
    refetchInterval: 60_000,
  });
  const [working, setWorking] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const headers = { "content-type": "application/json", "x-csrf-token": csrf };

  async function run(key: string, done: string, call: () => Promise<unknown>) {
    setWorking(key);
    setMessage("");
    try {
      await call();
      setMessage(done);
      await queryClient.invalidateQueries({ queryKey: pollPostsKey });
      return true;
    } catch (e) {
      setMessage((e as Error).message);
      return false;
    } finally {
      setWorking(null);
    }
  }
  const post = (suffix: string, body: unknown, method = "POST") =>
    api(`${path}${suffix}`, { method, headers, body: JSON.stringify(body) });

  if (query.isError)
    return (
      <section aria-label="Poll posts" className="rounded-xl border bg-card p-4 sm:p-5">
        <h2 className="font-medium">Poll posts</h2>
        <p role="alert" className="mt-2 text-sm text-destructive">
          {query.error.message}
        </p>
      </section>
    );
  const data = query.data?.data;
  if (!data || !Array.isArray(data.upcoming) || !Array.isArray(data.history)) return null;
  const { settings, polls } = data;
  const days = byDay(data.upcoming);
  const restorable = (p: PollPost) =>
    p.status === "skipped" &&
    p.deliveries.length === 0 &&
    Date.parse(p.slotAt) > Date.now() + 30 * 60_000;

  return (
    <section aria-label="Poll posts" className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Vote className="h-4 w-4 text-primary" aria-hidden />
          <h2 className="font-medium">Poll posts</h2>
          <span className="text-xs text-muted-foreground">
            {!settings.enabled
              ? "Posting is switched off on the server. Plans and approvals still work."
              : settings.paused
                ? "Paused. Nothing is prepared or sent."
                : settings.approval
                  ? "Only approved posts go out."
                  : "Posts go out without approval."}
          </span>
        </div>
        <Button
          size="sm"
          variant={settings.paused ? "default" : "outline"}
          disabled={disabled || working !== null}
          onClick={() => {
            if (
              !settings.paused &&
              !window.confirm(
                "Pause poll posts? Queued posts that have not gone out are taken back.",
              )
            )
              return;
            void run("pause", settings.paused ? "Poll posts resumed." : "Poll posts paused.", () =>
              post("/pause", { paused: !settings.paused }),
            );
          }}
        >
          {settings.paused ? "Resume posting" : "Pause posting"}
        </Button>
      </div>
      {message && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
      {days.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Nothing planned. Posts are planned for open polls up to {dayLabel(settings.endDate)}.
        </p>
      )}
      {days.map(([day, posts]) => (
        <div key={day} className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-medium">{dayLabel(day)}</h3>
            {posts.filter((p) => p.status === "planned").length > 1 && (
              <Button
                size="sm"
                variant="ghost"
                disabled={disabled || working !== null}
                onClick={() =>
                  void run(`day:${day}`, `Approved the posts for ${dayLabel(day)}.`, () =>
                    post("/approve", { date: day }),
                  )
                }
              >
                Approve the day
              </Button>
            )}
          </div>
          <ul className="divide-y rounded-lg border">
            {posts.map((p) => (
              <PostRow
                key={p.id}
                post={p}
                polls={polls}
                disabled={disabled || (working !== null && working !== p.id)}
                working={working === p.id}
                onApprove={() =>
                  void run(p.id, "Approved.", () => post("/approve", { ids: [p.id] }))
                }
                onSkip={() => void run(p.id, "Skipped.", () => post(`/${p.id}/skip`, {}))}
                onSave={(change) => run(p.id, "Saved.", () => post(`/${p.id}`, change, "PUT"))}
              />
            ))}
          </ul>
        </div>
      ))}
      <div>
        <Button variant="ghost" size="sm" onClick={() => setShowHistory((v) => !v)}>
          {showHistory
            ? "Hide the last two weeks"
            : `Show the last two weeks (${data.history.length})`}
        </Button>
        {showHistory && data.history.length === 0 && (
          <p className="px-3 text-sm text-muted-foreground">Nothing has gone out yet.</p>
        )}
        {showHistory && data.history.length > 0 && (
          <ul aria-label="Poll post history" className="mt-2 divide-y rounded-lg border">
            {data.history.map((p) => (
              <PostRow
                key={p.id}
                post={p}
                polls={polls}
                disabled={disabled || working !== null}
                working={working === p.id}
                onApprove={() => undefined}
                onSkip={() => undefined}
                onSave={async () => false}
                onRestore={
                  restorable(p)
                    ? () =>
                        void run(p.id, "Brought back and approved.", () =>
                          post("/approve", { ids: [p.id] }),
                        )
                    : undefined
                }
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
