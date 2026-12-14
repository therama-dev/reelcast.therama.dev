import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Film,
  History as HistoryIcon,
  Image as ImageIcon,
  Newspaper,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
} from "lucide-react";
import { Toaster, toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAdminSession } from "./AdminSession";
import { PublishOnReelCast } from "./PublishOnReelCast";
import { XComposerLink } from "./XComposerLink";
import { api } from "./queries";
import {
  CreateVideoForm,
  ImageDropzone,
  StudioCreateDialog,
  imageBase64,
  type Article,
  type GenerationOptions,
} from "./StudioCreateDialog";
import {
  activeStages,
  ArticlePostingHistory,
  dateText,
  DeliverySummary,
  ProgressIcon,
  selectClass,
  stageText,
  studioKey,
  videoBase,
  VideoHistory,
  type Delivery,
  type History,
} from "./StudioHistory";
import {
  appendLink,
  canAbortGeneration,
  communityPlatforms,
  destinations,
  istPresetLocal,
  microblogPlatforms,
  platformAccount,
  platformDraft,
  platforms,
  schedulablePlatforms,
  scheduleUtc,
  shortFormPlatforms,
  type Platform,
  type StudioEdit,
  type StudioJob,
} from "./studio-platforms";

type Status = {
  id: string;
  active: boolean;
  status: string;
  stage: string;
  archiveStatus: string;
  attemptCount: number;
  archiveAttemptCount: number;
  lastError: string | null;
  archiveError: string | null;
  metadataStatus: string | null;
  siteStatus: string | null;
  updatedAt: string;
  deliveries: Delivery[];
};
type Write = { path: string; body?: object };
type DeliveryAction = "retry" | "manual" | "reconcile" | "schedule" | "retry-later";

const staticRead = { refetchOnWindowFocus: false, refetchOnReconnect: false } as const;
const pipelineSteps = [
  { key: "script", label: "Script" },
  { key: "narration", label: "Voice & Captions" },
  { key: "render", label: "Render" },
  { key: "verify", label: "Verify & Store" },
] as const;

const labels: Record<string, string> = {
  script: "Writing the English narration script",
  narration: "Generating voice and timed captions",
  render: "Rendering the video",
  validation: "Validating video and audio",
};
const detailLabels = {
  threads: "Topic tag",
  discord: "Attachment title",
  slack: "File title",
  mastodon: "Video description for accessibility",
  bluesky: "Video description for accessibility",
};
const byteLabel = (bytes: number) =>
  bytes === 50_000_000 ? "50 MB" : (bytes / 1024 / 1024).toFixed(0) + " MiB";
const uploadPages: Record<Platform, string> = {
  telegram: "https://web.telegram.org/",
  instagram: "https://www.instagram.com/",
  facebook: "https://www.facebook.com/",
  youtube: "https://studio.youtube.com/",
  threads: "https://www.threads.com/",
  discord: "https://discord.com/channels/@me",
  slack: "https://app.slack.com/client",
  mastodon: "https://joinmastodon.org/",
  bluesky: "https://bsky.app/",
};

function PipelineStepper({ status }: { status: Status }) {
  const stageOrder = ["script", "narration", "render", "validation"];
  const currentIdx = stageOrder.indexOf(status.stage);
  const isVerified = status.archiveStatus === "verified";
  const isFailed = status.status === "failed" || status.archiveStatus === "failed";
  const isCancelled = status.status === "cancelled";

  const stepState = (idx: number) => {
    if (isVerified) return "done";
    if (isCancelled) return "cancelled";
    if (status.status === "completed") {
      return idx < 3 ? "done" : isFailed ? "failed" : "active";
    }
    if (status.status === "failed") {
      return idx < currentIdx ? "done" : idx === currentIdx ? "failed" : "pending";
    }
    if (status.status === "queued") return idx === 0 ? "active" : "pending";
    return idx < currentIdx ? "done" : idx === currentIdx ? "active" : "pending";
  };

  return (
    <div className="grid grid-cols-4 gap-1.5" aria-label="Video pipeline progress">
      {pipelineSteps.map((step, idx) => {
        const state = stepState(idx);
        return (
          <div
            key={step.key}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium ${
              state === "done"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : state === "active"
                  ? "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                  : state === "failed"
                    ? "border-destructive/40 bg-destructive/10 text-destructive"
                    : "border-border bg-muted/30 text-muted-foreground"
            }`}
          >
            {state === "done" ? (
              <Check className="size-3.5 shrink-0" aria-hidden="true" />
            ) : state === "active" ? (
              <ProgressIcon />
            ) : state === "failed" ? (
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <span className="size-2 shrink-0 rounded-full bg-current opacity-40" />
            )}
            <span className="truncate">{step.label}</span>
          </div>
        );
      })}
    </div>
  );
}

function PublishScheduleTime({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid gap-1 text-xs font-medium">
      {label}
      <Input
        type="datetime-local"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function InstagramScheduleHandoff({
  job,
  copy,
  played,
}: {
  job: StudioJob;
  copy: string;
  played: boolean;
}) {
  const [approved, setApproved] = useState(false);
  const ready = played && approved;
  return (
    <div className="space-y-2.5 rounded-md border bg-background p-3 text-xs">
      <p className="text-muted-foreground">
        Schedule Instagram Reels in Meta Business Suite, then record the published post URL below.
        Use <strong>Meta 4:5 MP4</strong> (1080×1350) for Instagram Feed / Meta Business Suite posts (4:5–16:9), or <strong>verified MP4</strong> (9:16) for Create Reel.
      </p>
      <label className="flex items-start gap-2">
        <Checkbox
          className="mt-0.5"
          disabled={!played}
          checked={ready}
          onCheckedChange={(checked) => setApproved(checked === true)}
        />
        <span>
          I reviewed the video and approve this copy and ReelCast link for Instagram scheduling.
        </span>
      </label>
      <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-words rounded border bg-muted/30 p-2 font-sans">
        {copy}
      </pre>
      {ready && (
        <div className="flex flex-wrap items-center gap-3">
          <a
            href={"/api/" + videoBase + "/studio/" + job.id + "/download?format=meta"}
            className="inline-flex items-center gap-1 underline"
          >
            <Download className="size-3.5" aria-hidden="true" /> Download Meta 4:5 MP4
          </a>
          <a
            href={"/api/" + videoBase + "/studio/" + job.id + "/download"}
            className="inline-flex items-center gap-1 underline"
          >
            <Download className="size-3.5" aria-hidden="true" /> Download verified MP4
          </a>
          <button
            type="button"
            className="inline-flex items-center gap-1 underline"
            onClick={() =>
              void navigator.clipboard
                .writeText(copy)
                .then(() => toast.success("Instagram caption copied."))
                .catch(() => toast.error("Could not copy the Instagram caption."))
            }
          >
            <Copy className="size-3.5" aria-hidden="true" /> Copy Instagram caption
          </button>
          <a
            href="https://business.facebook.com/latest/planner"
            className="inline-flex items-center gap-1 underline"
            target="_blank"
            rel="noreferrer"
          >
            Open Meta Business Suite <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        </div>
      )}
    </div>
  );
}

function DeliveryStatusBadge({ delivery }: { delivery?: Delivery }) {
  if (!delivery) {
    return <Badge variant="outline">Ready</Badge>;
  }
  if (delivery.status === "sent" || delivery.status === "manual") {
    return (
      <Badge
        variant="secondary"
        className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
      >
        {delivery.status === "manual" ? "Manual" : "Published"}
      </Badge>
    );
  }
  if (delivery.status === "scheduled") {
    return (
      <Badge variant="secondary" className="bg-amber-500/10 text-amber-700 dark:text-amber-300">
        Scheduled
      </Badge>
    );
  }
  if (activeStages.includes(delivery.status)) {
    return (
      <Badge variant="secondary" className="gap-1 bg-blue-500/10 text-blue-700 dark:text-blue-300">
        <ProgressIcon />
        {stageText[delivery.status] ?? delivery.status}
      </Badge>
    );
  }
  if (["failed", "unconfirmed", "private"].includes(delivery.status)) {
    return <Badge variant="destructive">{stageText[delivery.status] ?? delivery.status}</Badge>;
  }
  return <Badge variant="outline">{stageText[delivery.status] ?? delivery.status}</Badge>;
}

function UnifiedDestinationCard({
  job,
  platform,
  delivery,
  edit,
  selected,
  disabled,
  played,
  busy,
  expanded,
  initiallyManual = false,
  onToggleExpand,
  onToggleSelect,
  onUpdateEdit,
  onOpenInstagramSchedule,
  onRunDeliveryAction,
  onRegenerateAiCopy,
  regeneratingAi,
}: {
  job: StudioJob;
  platform: Platform;
  delivery?: Delivery;
  edit: StudioEdit;
  selected: boolean;
  disabled: boolean;
  played: boolean;
  busy: boolean;
  expanded: boolean;
  initiallyManual?: boolean;
  onToggleExpand: () => void;
  onToggleSelect: () => void;
  onUpdateEdit: (edit: StudioEdit) => void;
  onOpenInstagramSchedule?: () => void;
  onRunDeliveryAction: (destination: Platform, action: DeliveryAction, value?: string) => void;
  onRegenerateAiCopy?: () => void;
  regeneratingAi?: boolean;
}) {
  const [manual, setManual] = useState(initiallyManual);
  const [editingRetry, setEditingRetry] = useState(false);
  const [retryText, setRetryText] = useState("");
  const [manualUrl, setManualUrl] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleTime, setRescheduleTime] = useState("");

  useEffect(() => {
    if (initiallyManual) setManual(true);
  }, [initiallyManual]);

  const { csrf } = useAdminSession();
  const scriptPost = useMutation({
    mutationFn: ({ isDryRun }: { isDryRun: boolean }) =>
      api<{ id: string; status: string; postUrl?: string }>("v2/editorial/auto-post/studio-run", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({
          platform,
          articleId: job.articleId,
          videoJobId: job.id,
          caption: edit.copy,
          hashtags: edit.tags,
          dryRun: isDryRun,
        }),
      }),
    onSuccess: (res, vars) => {
      toast.success(
        vars.isDryRun
          ? `${platforms[platform]} browser dry-run complete.`
          : `${platforms[platform]} posted via browser script.`,
      );
      if (res.postUrl && !vars.isDryRun) {
        setPostUrl(res.postUrl);
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Browser script failed.");
    },
  });

  const account = platformAccount(job, platform);
  const draft = platformDraft(job, platform, edit);
  const limits = job.eligibility?.[platform];
  const rule = limits
    ? `${byteLabel(limits.maxBytes)} · ${limits.minSeconds}–${limits.maxSeconds}s`
    : null;
  const upload = job.socialUploads?.find((item) => item.destination === platform);
  const canSchedule = schedulablePlatforms.has(platform);
  const unit =
    platform === "threads" || platform === "youtube"
      ? "bytes"
      : platform === "bluesky"
        ? "graphemes"
        : "chars";

  const isStarted = Boolean(delivery);
  const missingLink = delivery?.status === "sent" && !delivery.postUrl;
  const terminal =
    !delivery ||
    ["failed", "unconfirmed", "private", "cancelled"].includes(delivery.status) ||
    missingLink;
  const nativeInstagram = platform === "instagram" && (!delivery || delivery.retryable);
  const rescheduledAt = scheduleUtc(rescheduleTime);
  const accountUrl =
    platform === "mastodon" && account.label.startsWith("https://")
      ? account.label
      : uploadPages[platform];

  const checkboxLabel =
    platform === "instagram" ? `${platforms[platform]} · Publish now` : platforms[platform];

  return (
    <article
      aria-label={
        isStarted || manual ? `${platforms[platform]} delivery` : `${platforms[platform]} preview`
      }
      className={`rounded-xl border transition-colors ${
        selected ? "border-primary bg-primary/[0.03] ring-1 ring-primary/40" : "bg-card"
      }`}
    >
      {/* Compact Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-2 p-3.5">
        <div className="flex min-w-0 items-start gap-2.5">
          {!isStarted && (
            <Checkbox
              aria-label={checkboxLabel}
              className="mt-1 shrink-0"
              disabled={disabled || Boolean(draft.blocked)}
              checked={selected}
              onCheckedChange={() => onToggleSelect()}
            />
          )}
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{platforms[platform]}</span>
              <DeliveryStatusBadge delivery={delivery} />
              {platform === "instagram" && !isStarted && (
                <Badge variant="outline" className="text-[11px]">
                  Publish now
                </Badge>
              )}
              {!isStarted && edit.scheduleTime && canSchedule && (
                <Badge
                  variant="secondary"
                  className="gap-1 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                >
                  <CalendarClock className="size-3" aria-hidden="true" />
                  {edit.scheduleTime.replace("T", " ")} IST
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {account.label}
              {rule ? ` · ${rule}` : ""}
              {!isStarted && ` · ${draft.size}/${draft.max} ${unit}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {!isStarted && platform === "instagram" && onOpenInstagramSchedule && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              disabled={disabled}
              onClick={onOpenInstagramSchedule}
            >
              Schedule in Meta Business Suite
            </Button>
          )}
          {!isStarted && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 gap-1 px-2 text-xs"
              onClick={onToggleExpand}
            >
              {expanded ? (
                <>
                  Hide <ChevronUp className="size-3.5" aria-hidden="true" />
                </>
              ) : (
                <>
                  Edit <ChevronDown className="size-3.5" aria-hidden="true" />
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {/* Preview snippet or error when collapsed */}
      {!isStarted && !expanded && (
        <div className="border-t px-3.5 py-2 text-xs text-muted-foreground">
          {draft.blocked ? (
            <p className="text-destructive">{draft.blocked}</p>
          ) : (
            <p className="line-clamp-2 whitespace-pre-wrap break-words">{draft.preview}</p>
          )}
          {!draft.blocked && !draft.valid && (
            <p className="mt-1 font-medium text-destructive">
              Copy or required fields need attention before approval.
            </p>
          )}
        </div>
      )}

      {/* Expanded Draft Editor (for unstarted platforms) */}
      {!isStarted && expanded && (
        <div className="space-y-3 border-t bg-muted/15 p-3.5 text-sm">
          {draft.blocked ? (
            <p className="text-xs text-destructive">{draft.blocked}</p>
          ) : (
            <>
              {platform === "youtube" && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="grid gap-1 text-xs font-medium sm:col-span-2">
                    YouTube title
                    <Input
                      value={draft.title ?? ""}
                      maxLength={100}
                      onChange={(event) => onUpdateEdit({ title: event.target.value })}
                    />
                  </label>
                  <label className="grid gap-1 text-xs font-medium">
                    YouTube audience
                    <select
                      className={selectClass + " text-sm"}
                      value={draft.audience ?? "general"}
                      onChange={(event) => onUpdateEdit({ audience: event.target.value })}
                    >
                      <option value="">Choose an audience</option>
                      <option value="general">General audience</option>
                      <option value="children">Made for kids</option>
                    </select>
                  </label>
                  <label className="grid gap-1 text-xs font-medium">
                    YouTube category
                    <select
                      className={selectClass + " text-sm"}
                      value={draft.categoryId ?? "24"}
                      onChange={(event) =>
                        onUpdateEdit({ categoryId: event.target.value as "1" | "24" })
                      }
                    >
                      <option value="24">Entertainment</option>
                      <option value="1">Film &amp; Animation</option>
                    </select>
                  </label>
                </div>
              )}

              <label className="grid gap-1 text-xs font-medium">
                {platforms[platform]} caption or description
                <Textarea
                  rows={3}
                  value={draft.text}
                  onChange={(event) => onUpdateEdit({ text: event.target.value })}
                />
              </label>

              {(platform === "telegram" || platform === "youtube") && (
                <label className="grid gap-1 text-xs font-medium">
                  {platform === "telegram"
                    ? "Telegram hashtags (one per line)"
                    : "YouTube tags (one per line)"}
                  <Textarea
                    rows={2}
                    value={draft.tags ?? ""}
                    onChange={(event) => onUpdateEdit({ tags: event.target.value })}
                  />
                </label>
              )}

              {platform !== "telegram" &&
                platform !== "instagram" &&
                platform !== "facebook" &&
                platform !== "youtube" && (
                  <label className="grid gap-1 text-xs font-medium">
                    {detailLabels[platform]}
                    <Input
                      value={draft.detail ?? ""}
                      maxLength={upload?.limits.detail ?? 250}
                      onChange={(event) => onUpdateEdit({ detail: event.target.value })}
                    />
                  </label>
                )}

              {canSchedule && (
                <PublishScheduleTime
                  label={`${platforms[platform]} publish time (IST)`}
                  value={edit.scheduleTime ?? ""}
                  onChange={(scheduleTime) => onUpdateEdit({ scheduleTime })}
                />
              )}

              <div className="space-y-1.5 rounded-md border bg-background p-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-muted-foreground">
                      Post preview · {draft.size}/{draft.max} {unit}
                    </span>
                    {job.socialMetadata?.status === "ready" && (
                      <Badge
                        variant="secondary"
                        className="bg-indigo-500/10 text-[10px] text-indigo-700 dark:text-indigo-300"
                      >
                        AI Draft Ready
                      </Badge>
                    )}
                  </div>
                  {job.socialMetadata?.enabled && onRegenerateAiCopy && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-[11px]"
                      disabled={regeneratingAi}
                      onClick={onRegenerateAiCopy}
                    >
                      <Sparkles className="mr-1 size-3" aria-hidden="true" />
                      Regenerate AI Copy
                    </Button>
                  )}
                </div>
                {draft.max > 0 && (
                  <div
                    className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                    aria-label={`${platforms[platform]} length meter`}
                  >
                    <div
                      className={`h-full transition-all ${
                        draft.size > draft.max
                          ? "bg-destructive"
                          : draft.size / draft.max > 0.85
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      }`}
                      style={{
                        width: `${Math.min(100, Math.round((draft.size / draft.max) * 100))}%`,
                      }}
                    />
                  </div>
                )}
                <p className="whitespace-pre-wrap break-words pt-0.5">{draft.preview}</p>
              </div>
              {!draft.valid && (
                <p className="text-xs text-destructive">Check required fields and limits.</p>
              )}
            </>
          )}
        </div>
      )}

      {/* Delivery Progress & Recovery (for started platforms or manual share) */}
      {(isStarted || manual) && (
        <div className="space-y-2.5 border-t bg-muted/15 p-3.5 text-sm">
          {delivery && <DeliverySummary delivery={delivery} />}

          {delivery?.history?.length ? (
            <Popover>
              <PopoverTrigger asChild>
                <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs">
                  View Logs ({delivery.history.length})
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-80 space-y-2 p-3 text-xs">
                <p className="font-semibold">Stage &amp; attempt logs</p>
                <ul className="max-h-56 space-y-1.5 overflow-auto border-l pl-2.5 text-muted-foreground">
                  {delivery.history.map((item) => (
                    <li key={item.id}>
                      {dateText(item.at)} IST · {stageText[item.stage] ?? item.stage}
                      {item.attempt ? ` · Attempt ${item.attempt}` : ""}
                      {item.error ? ` · ${item.error}` : ""}
                    </li>
                  ))}
                </ul>
              </PopoverContent>
            </Popover>
          ) : null}

          {delivery?.status === "scheduled" && (
            <div className="flex flex-wrap gap-2">
              {platform === "instagram" && (
                <p className="w-full text-xs text-muted-foreground">
                  Previously scheduled through ReelCast.
                </p>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => onRunDeliveryAction(platform, "schedule")}
              >
                Cancel schedule
              </Button>
              {canSchedule && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!played || busy}
                  onClick={() => setRescheduleOpen(!rescheduleOpen)}
                >
                  Change time
                </Button>
              )}
            </div>
          )}

          {rescheduleOpen &&
            canSchedule &&
            (delivery?.status === "scheduled" || delivery?.retryable) && (
              <div className="space-y-2 rounded-md border bg-background p-2.5">
                <PublishScheduleTime
                  label={`${platforms[platform]} publish time (IST)`}
                  value={rescheduleTime}
                  onChange={setRescheduleTime}
                />
                <Button
                  size="sm"
                  disabled={!played || busy || !rescheduledAt}
                  onClick={() => {
                    if (rescheduledAt) {
                      onRunDeliveryAction(
                        platform,
                        delivery.status === "scheduled" ? "schedule" : "retry-later",
                        rescheduledAt,
                      );
                    }
                  }}
                >
                  {delivery.status === "scheduled" ? "Save new time" : "Approve scheduled retry"}
                </Button>
              </div>
            )}

          {terminal && (
            <div className="space-y-2">
              {!played && (
                <p className="text-xs text-muted-foreground">
                  Play the video to enable delivery actions.
                </p>
              )}
              <div className="flex flex-wrap gap-1.5">
                {delivery?.retryable && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!played || busy}
                      onClick={() => onRunDeliveryAction(platform, "retry")}
                    >
                      <RotateCcw className="mr-1 size-3.5" aria-hidden="true" />
                      Retry saved copy
                    </Button>
                    {canSchedule && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!played || busy}
                        onClick={() => setRescheduleOpen(!rescheduleOpen)}
                      >
                        Schedule saved copy
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setRetryText(
                          (delivery.copy ?? draft.preview)
                            .split(/\s+/)
                            .filter(
                              (word) => word !== job.shortArticleUrl && word !== job.articleUrl,
                            )
                            .join(" "),
                        );
                        setEditingRetry(!editingRetry);
                        setConfirmed(false);
                      }}
                    >
                      Edit copy and retry
                    </Button>
                  </>
                )}
                {delivery && delivery.status !== "cancelled" && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!played || busy}
                    onClick={() => onRunDeliveryAction(platform, "reconcile")}
                  >
                    Check existing post
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setManual(!manual);
                    setConfirmed(false);
                  }}
                >
                  {nativeInstagram
                    ? "Schedule in Meta Business Suite"
                    : missingLink
                      ? "Record post link"
                      : "Manual upload / record link"}
                </Button>
                {(platform === "instagram" || platform === "facebook" || platform === "threads") &&
                  job.articleId && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy || scriptPost.isPending}
                        onClick={() => scriptPost.mutate({ isDryRun: true })}
                      >
                        Dry Run Script
                      </Button>
                      <Button
                        size="sm"
                        disabled={busy || scriptPost.isPending}
                        onClick={() => scriptPost.mutate({ isDryRun: false })}
                      >
                        {scriptPost.isPending ? "Posting…" : "Post via Browser Script"}
                      </Button>
                    </>
                  )}
              </div>

              {editingRetry && (
                <div className="space-y-2 rounded-md border bg-background p-2.5">
                  <label className="grid gap-1 text-xs font-medium">
                    Revised copy
                    <Textarea
                      value={retryText}
                      onChange={(event) => {
                        setRetryText(event.target.value);
                        setConfirmed(false);
                      }}
                    />
                  </label>
                  <p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">
                    {appendLink(retryText.trim(), job.shortArticleUrl ?? "")}
                  </p>
                  <label className="flex items-start gap-2 text-xs">
                    <Checkbox
                      className="mt-0.5"
                      checked={confirmed}
                      onCheckedChange={(checked) => setConfirmed(checked === true)}
                    />
                    <span>I approve sending this revised copy.</span>
                  </label>
                  <Button
                    size="sm"
                    disabled={!played || busy || !confirmed || !retryText.trim()}
                    onClick={() => onRunDeliveryAction(platform, "retry", retryText.trim())}
                  >
                    Approve edited retry
                  </Button>
                </div>
              )}

              {manual && (
                <div className="space-y-2.5 rounded-md border bg-background p-2.5 text-xs">
                  {nativeInstagram ? (
                    <InstagramScheduleHandoff
                      job={job}
                      copy={appendLink(delivery?.copy ?? draft.preview, job.shortArticleUrl ?? "")}
                      played={played}
                    />
                  ) : (
                    <>
                      <p className="text-muted-foreground">
                        {missingLink
                          ? "Find the existing post in the destination account and record its direct link."
                          : "Check for an existing post before uploading the verified MP4. Record the direct post link here."}
                      </p>
                      <div className="flex flex-wrap gap-3">
                        <a
                          href={"/api/" + videoBase + "/studio/" + job.id + "/download"}
                          className="inline-flex items-center gap-1 underline"
                        >
                          <Download className="size-3.5" aria-hidden="true" /> Download MP4
                        </a>
                        <a
                          href={accountUrl}
                          className="inline-flex items-center gap-1 underline"
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open {platforms[platform]}{" "}
                          <ExternalLink className="size-3" aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 underline"
                          onClick={() =>
                            void navigator.clipboard
                              .writeText(delivery?.copy ?? draft.preview)
                              .then(() => toast.success("Post copy copied."))
                              .catch(() => toast.error("Could not copy the post text."))
                          }
                        >
                          <Copy className="size-3.5" aria-hidden="true" /> Copy post text
                        </button>
                      </div>
                    </>
                  )}
                  <label className="grid gap-1 font-medium">
                    Direct post URL
                    <Input
                      type="url"
                      placeholder="https://…"
                      value={manualUrl}
                      onChange={(event) => {
                        setManualUrl(event.target.value);
                        setConfirmed(false);
                      }}
                    />
                  </label>
                  <label className="flex items-start gap-2">
                    <Checkbox
                      className="mt-0.5"
                      checked={confirmed}
                      onCheckedChange={(checked) => setConfirmed(checked === true)}
                    />
                    <span>
                      I checked that the post is live on the intended account with this video and
                      ReelCast article link.
                    </span>
                  </label>
                  <Button
                    size="sm"
                    disabled={
                      !played || busy || !confirmed || !manualUrl.trim() || !job.shortArticleUrl
                    }
                    onClick={() => onRunDeliveryAction(platform, "manual", manualUrl.trim())}
                  >
                    Record manual post
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function ReviewVideo({
  job,
  status,
  focus,
  write,
  refresh,
  abort,
  aborting,
  editOptions,
  loadingOptions,
}: {
  job: StudioJob;
  status?: Status;
  focus?: Platform;
  write: <T>(request: Write) => Promise<T>;
  refresh: () => Promise<unknown>;
  abort: (id: string) => void;
  aborting: boolean;
  editOptions: () => void;
  loadingOptions: boolean;
}) {
  const [played, setPlayed] = useState(false);
  const [playError, setPlayError] = useState(false);
  const [posterMs, setPosterMs] = useState(0);
  const [retryImage, setRetryImage] = useState<File>();
  const [selected, setSelected] = useState<Platform[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [edits, setEdits] = useState<Partial<Record<Platform, StudioEdit>>>({});
  const [scheduleMode, setScheduleMode] = useState<"now" | "schedule">("now");
  const [batchScheduleTime, setBatchScheduleTime] = useState("");
  const [confirmed, setConfirmed] = useState("");
  const [instagramHandoffOpen, setInstagramHandoffOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const archive = status?.archiveStatus === "verified" ? job.archiveAssets?.video : undefined;

  const transcript = useQuery({
    queryKey: [...studioKey, "transcript", job.id, job.archiveAssets?.manifest?.sha256],
    enabled: Boolean(job.archiveAssets?.manifest),
    ...staticRead,
    retry: false,
    queryFn: ({ signal }) =>
      api<{ data: string }>(
        videoBase + "/jobs/" + encodeURIComponent(job.id) + "/reelcast/preview/transcript",
        { signal },
      ),
  });

  const restart = useMutation({
    mutationFn: async () => {
      if (status?.status === "failed") {
        return write({
          path: "/jobs/" + job.id + "/retry",
          body: {
            attempt: status.attemptCount,
            ...(retryImage ? { customImage: await imageBase64(retryImage) } : {}),
          },
        });
      }
      return write({
        path: "/jobs/" + job.id + "/archive/retry",
        body: { attempt: status?.archiveAttemptCount ?? 0 },
      });
    },
    onSuccess: async () => {
      setRetryImage(undefined);
      toast.success("Retry queued.");
      await refresh();
    },
  });

  const change = useMutation({
    mutationFn: ({ request }: { request: Write; success: string }) => write(request),
    onSuccess: async (_, variables) => {
      toast.success(variables.success);
      setConfirmed("");
      await refresh();
    },
  });

  const publication = status?.deliveries ?? [];
  const known = new Set(publication.map((delivery) => delivery.destination));

  // Auto-expand focused platform from History
  useEffect(() => {
    if (focus) {
      setExpanded((current) => ({ ...current, [focus]: true }));
    }
  }, [focus]);

  const drafts = selected
    .filter((id) => !known.has(id))
    .map((destination) => ({
      destination,
      edit: edits[destination] ?? {},
      draft: platformDraft(job, destination, edits[destination]),
    }));

  const outbound = drafts.map(({ destination, edit, draft }) => ({
    destination,
    copy: {
      ...draft.copy,
      ...(schedulablePlatforms.has(destination) && edit.scheduleTime
        ? { scheduledAt: scheduleUtc(edit.scheduleTime) }
        : {}),
    },
  }));

  const hasSchedule = outbound.some(
    (item) => "scheduledAt" in item.copy && Boolean(item.copy.scheduledAt),
  );
  const immediateDestinations = drafts
    .filter(
      ({ destination, edit }) =>
        !schedulablePlatforms.has(destination) || !scheduleUtc(edit.scheduleTime ?? ""),
    )
    .map(({ destination }) => platforms[destination]);

  const batchDestinations = selected.filter((id) => !known.has(id) && schedulablePlatforms.has(id));
  const readyPlatforms = destinations.filter(
    (id) => !known.has(id) && !platformDraft(job, id, edits[id]).blocked,
  );

  const signature = JSON.stringify(outbound);
  const invalidDrafts = drafts.filter(({ draft }) => Boolean(draft.blocked) || !draft.valid);
  const invalidSchedules = drafts.filter(
    ({ destination, edit }) =>
      Boolean(edit.scheduleTime) &&
      schedulablePlatforms.has(destination) &&
      !scheduleUtc(edit.scheduleTime ?? ""),
  );
  const canApprove =
    played &&
    Boolean(archive && job.shortArticleUrl && drafts.length) &&
    invalidDrafts.length === 0 &&
    invalidSchedules.length === 0;
  const approveBlocker = !played
    ? "Play the saved video on the left to unlock approval."
    : !job.shortArticleUrl
      ? "The ReelCast short link is unavailable."
      : invalidDrafts.length > 0
        ? "Fix copy or required fields on: " +
          invalidDrafts.map(({ destination }) => platforms[destination]).join(", ")
        : invalidSchedules.length > 0
          ? "Choose a future IST publish time for: " +
            invalidSchedules.map(({ destination }) => platforms[destination]).join(", ")
          : null;

  const runDeliveryAction = (destination: Platform, action: DeliveryAction, value?: string) => {
    if (!archive) return;
    const common = { destination, archiveSha256: archive.sha256 };
    if (action === "retry" || action === "retry-later") {
      change.mutate({
        request: {
          path: "/jobs/" + job.id + "/delivery/retry",
          body: {
            ...common,
            articleUrl: job.shortArticleUrl,
            ...(action === "retry" && value ? { text: value } : {}),
            ...(action === "retry-later" && value ? { scheduledAt: value } : {}),
          },
        },
        success:
          action === "retry-later"
            ? platforms[destination] + " retry scheduled."
            : platforms[destination] + " retry queued.",
      });
    } else if (action === "schedule") {
      change.mutate({
        request: {
          path: "/studio/" + job.id + "/schedule",
          body: { ...common, scheduledAt: value ?? null },
        },
        success: platforms[destination] + (value ? " schedule updated." : " schedule cancelled."),
      });
    } else {
      change.mutate({
        request: {
          path: "/studio/" + job.id + "/" + action,
          body:
            action === "manual"
              ? { ...common, postUrl: value, confirmed: true, articleUrl: job.shortArticleUrl }
              : common,
        },
        success: action === "manual" ? "Manual post recorded." : "Provider confirmed the post.",
      });
    }
  };

  const applySharedSchedule = (timeValue: string) => {
    if (!scheduleUtc(timeValue)) return;
    setEdits((current) => {
      const next = { ...current };
      for (const platform of batchDestinations) {
        next[platform] = { ...next[platform], scheduleTime: timeValue };
      }
      return next;
    });
    setConfirmed("");
    toast.success("Shared time applied to the selected platforms.");
  };

  const selectGroup = (group: Platform[]) => {
    const eligible = group.filter(
      (id) => !known.has(id) && !platformDraft(job, id, edits[id]).blocked,
    );
    setSelected(eligible);
    setConfirmed("");
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      {/* LEFT COLUMN: Pipeline + Unified Player + Transcript */}
      <section aria-label="Video review" className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="text-lg font-semibold leading-snug">{job.title}</h2>
          </div>
          {job.shortArticleUrl && (
            <a
              className="inline-flex items-center gap-1 break-all text-xs text-muted-foreground underline hover:text-foreground"
              href={job.shortArticleUrl}
              target="_blank"
              rel="noreferrer"
            >
              {job.shortArticleUrl} <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          )}
        </div>

        {status && (
          <div className="space-y-2.5">
            <PipelineStepper status={status} />
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2 text-xs"
            >
              <span className="font-medium">
                {status.active && (
                  <>
                    <ProgressIcon />{" "}
                  </>
                )}
                {status.status === "running"
                  ? (labels[status.stage] ?? status.stage)
                  : status.status === "queued"
                    ? "Waiting for the video worker"
                    : status.status === "cancelled"
                      ? "Generation aborted"
                      : status.status === "failed"
                        ? "Video generation failed"
                        : status.archiveStatus === "verified"
                          ? "Verified and ready to publish"
                          : status.archiveStatus === "failed"
                            ? "Storage verification failed"
                            : "Saving and verifying video"}
                {status.attemptCount > 0 && ` · Render attempt ${status.attemptCount}`}
              </span>
              {status.updatedAt && (
                <span className="text-muted-foreground">{dateText(status.updatedAt)} IST</span>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {status && canAbortGeneration(status) && (
            <Button size="sm" variant="outline" disabled={aborting} onClick={() => abort(job.id)}>
              <Square className="mr-1.5 size-3.5" aria-hidden="true" />
              {aborting ? "Aborting…" : "Abort generation"}
            </Button>
          )}
          {status?.status === "cancelled" && (
            <Button size="sm" variant="outline" disabled={loadingOptions} onClick={editOptions}>
              Change options and regenerate
            </Button>
          )}
        </div>

        {(status?.lastError || status?.archiveError) && (
          <p role="alert" className="rounded-md bg-destructive/10 p-2.5 text-xs text-destructive">
            {status.lastError ?? status.archiveError}
          </p>
        )}

        {(status?.status === "failed" || status?.archiveStatus === "failed") && (
          <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
            {status.status === "failed" && <ImageDropzone onChange={setRetryImage} compact />}
            <Button
              size="sm"
              variant="outline"
              disabled={restart.isPending}
              onClick={() => restart.mutate()}
            >
              <RotateCcw className="mr-1.5 size-3.5" aria-hidden="true" />
              {status.status === "failed" ? "Retry generation" : "Retry storage verification"}
            </Button>
          </div>
        )}

        {archive && (
          <div className="space-y-3">
            <div className="overflow-hidden rounded-lg border bg-black">
              <video
                ref={videoRef}
                controls
                playsInline
                preload="none"
                aria-label="Saved video preview"
                className="mx-auto max-h-[58vh] w-full"
                src={"/api/" + videoBase + "/jobs/" + job.id + "/preview"}
                onPlaying={() => {
                  setPlayed(true);
                  setPlayError(false);
                }}
                onError={() => {
                  setPlayed(false);
                  setPlayError(true);
                }}
              >
                {job.archiveAssets?.manifest && (
                  <track
                    kind="captions"
                    srcLang="en"
                    label="English"
                    src={"/api/" + videoBase + "/jobs/" + job.id + "/reelcast/preview/captions.vtt"}
                  />
                )}
              </video>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              {played ? (
                <Badge
                  variant="secondary"
                  className="gap-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                >
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                  Watched &amp; unlocked for publishing
                </Badge>
              ) : (
                <Badge variant="outline" className="gap-1 text-muted-foreground">
                  <Play className="size-3" aria-hidden="true" />
                  Play the saved video to unlock publishing
                </Badge>
              )}
              {job.artifact && (
                <span className="text-muted-foreground">
                  {job.artifact.duration.toFixed(1)}s ·{" "}
                  {(job.artifact.bytes / 1024 / 1024).toFixed(2)} MiB
                </span>
              )}
            </div>

            {playError && (
              <p role="alert" className="text-xs text-destructive">
                Could not load the saved video. Reload the preview and try again.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t pt-3">
              {job.reelcast && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!played}
                  onClick={() => {
                    const current = videoRef.current;
                    if (!current) return;
                    current.pause();
                    const dur = job.artifact?.duration ?? 0;
                    const nextMs = Math.max(
                      0,
                      Math.min(
                        Math.floor(current.currentTime * 1000),
                        Math.max(0, Math.floor(dur * 1000) - 100),
                      ),
                    );
                    setPosterMs(nextMs);
                    toast.success(`Poster frame set at ${(nextMs / 1000).toFixed(1)}s.`);
                  }}
                >
                  <ImageIcon className="mr-1.5 size-3.5" aria-hidden="true" />
                  Set poster frame ({(posterMs / 1000).toFixed(1)}s)
                </Button>
              )}
              <Button size="sm" variant="outline" asChild>
                <a href={"/api/" + videoBase + "/studio/" + job.id + "/download"}>
                  <Download className="mr-1.5 size-3.5" aria-hidden="true" />
                  Download verified MP4
                </a>
              </Button>
              <XComposerLink
                title={job.title}
                articleId={job.articleUrl ? job.articleId : undefined}
                video
              />
            </div>
            <p className="text-xs text-muted-foreground">
              To post on X, download the MP4, attach it in the X composer, then click Post there.
            </p>

            {transcript.data && (
              <Tabs defaultValue="transcript" className="rounded-lg border bg-muted/20 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <TabsList className="h-7">
                    <TabsTrigger value="transcript" className="h-5 gap-1 px-2 text-[11px]">
                      <FileText className="size-3" aria-hidden="true" />
                      Transcript
                    </TabsTrigger>
                    {job.archiveAssets?.manifest && (
                      <TabsTrigger value="captions" className="h-5 px-2 text-[11px]">
                        Captions (.vtt)
                      </TabsTrigger>
                    )}
                  </TabsList>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-[11px] text-muted-foreground underline hover:text-foreground"
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(transcript.data.data)
                        .then(() => toast.success("Transcript copied."))
                        .catch(() => toast.error("Could not copy transcript."))
                    }
                  >
                    <Copy className="size-3" aria-hidden="true" /> Copy
                  </button>
                </div>
                <TabsContent value="transcript" className="mt-2">
                  <p className="max-h-44 overflow-auto whitespace-pre-wrap leading-relaxed text-muted-foreground">
                    {transcript.data.data}
                  </p>
                </TabsContent>
                {job.archiveAssets?.manifest && (
                  <TabsContent value="captions" className="mt-2 space-y-2">
                    <p className="text-muted-foreground">
                      Timed WebVTT captions are verified and attached to this video.
                    </p>
                    <a
                      href={
                        "/api/" +
                        videoBase +
                        "/jobs/" +
                        encodeURIComponent(job.id) +
                        "/reelcast/preview/captions.vtt"
                      }
                      download="captions.vtt"
                      className="inline-flex items-center gap-1 underline"
                    >
                      <Download className="size-3" aria-hidden="true" /> Download captions.vtt
                    </a>
                  </TabsContent>
                )}
              </Tabs>
            )}
            {transcript.isError && (
              <p role="alert" className="text-xs text-destructive">
                {transcript.error.message}
              </p>
            )}
          </div>
        )}
      </section>

      {/* RIGHT COLUMN: Unified Publish & Schedule Matrix */}
      <section
        aria-label="Social platform previews"
        className="space-y-4 rounded-xl border bg-card p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-semibold">Publish &amp; schedule</h3>
            <p className="text-xs text-muted-foreground">
              Select destinations, customize AI copy or schedule times, and approve in one place.
            </p>
          </div>
          {job.socialMetadata?.enabled &&
            ["missing", "failed"].includes(job.socialMetadata.status) && (
              <Button
                size="sm"
                variant="outline"
                disabled={change.isPending}
                onClick={() =>
                  change.mutate({
                    request: { path: "/jobs/" + job.id + "/social-metadata" },
                    success: "Social drafts queued.",
                  })
                }
              >
                <Sparkles className="mr-1.5 size-3.5" aria-hidden="true" />
                {job.socialMetadata.status === "failed"
                  ? "Retry social drafts"
                  : "Generate social drafts"}
              </Button>
            )}
        </div>

        {["queued", "running"].includes(status?.metadataStatus ?? "") && (
          <p role="status" className="text-xs text-muted-foreground">
            <ProgressIcon /> Preparing AI social drafts…
          </p>
        )}
        {job.socialMetadata?.lastError && (
          <p className="text-xs text-destructive">{job.socialMetadata.lastError}</p>
        )}

        {!archive ? (
          <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            Publishing controls will unlock automatically once the video finishes rendering and
            verifying.
          </div>
        ) : (
          <>
            {/* ReelCast Website Card (shares single playback unlock!) */}
            {job.reelcast && (
              <PublishOnReelCast
                site={job.reelcast}
                jobId={job.id}
                manifestSha256={
                  job.eligibility?.reelcast?.eligible === false
                    ? undefined
                    : job.archiveAssets?.manifest?.sha256
                }
                duration={job.artifact?.duration ?? 0}
                studioPlayed={played}
                studioPosterMs={posterMs}
                onChange={refresh}
              />
            )}

            {/* Quick-Select & Schedule Control Bar */}
            {readyPlatforms.length > 0 && (
              <div className="space-y-3 rounded-xl border bg-muted/20 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => selectGroup(readyPlatforms)}
                    >
                      Select all ready ({readyPlatforms.length})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => selectGroup(shortFormPlatforms)}
                    >
                      Short-form
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => selectGroup(communityPlatforms)}
                    >
                      Community
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => selectGroup(microblogPlatforms)}
                    >
                      Microblog
                    </Button>
                    {selected.length > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs text-muted-foreground"
                        onClick={() => {
                          setSelected([]);
                          setConfirmed("");
                        }}
                      >
                        Clear
                      </Button>
                    )}
                  </div>

                  <div className="inline-flex rounded-md border bg-background p-0.5 text-xs">
                    <button
                      type="button"
                      className={`rounded px-2.5 py-1 font-medium transition-colors ${
                        scheduleMode === "now"
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                      onClick={() => setScheduleMode("now")}
                    >
                      Publish now
                    </button>
                    <button
                      type="button"
                      className={`rounded px-2.5 py-1 font-medium transition-colors ${
                        scheduleMode === "schedule"
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                      onClick={() => setScheduleMode("schedule")}
                    >
                      Schedule
                    </button>
                  </div>
                </div>

                {(scheduleMode === "schedule" || batchDestinations.length > 1) && (
                  <fieldset
                    disabled={change.isPending || !status}
                    className="space-y-2 border-t pt-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-muted-foreground">Quick IST presets:</span>
                      {(
                        [
                          ["1h", "+1 hr"],
                          ["tonight", "Tonight 8 PM"],
                          ["tomorrow", "Tomorrow 9 AM"],
                        ] as const
                      ).map(([preset, label]) => (
                        <Button
                          key={preset}
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-[11px]"
                          onClick={() => {
                            const val = istPresetLocal(preset);
                            setBatchScheduleTime(val);
                            if (batchDestinations.length > 0) applySharedSchedule(val);
                          }}
                        >
                          {label}
                        </Button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-end gap-2">
                      <PublishScheduleTime
                        label="Shared publish time (IST)"
                        value={batchScheduleTime}
                        onChange={setBatchScheduleTime}
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!scheduleUtc(batchScheduleTime) || batchDestinations.length === 0}
                        onClick={() => applySharedSchedule(batchScheduleTime)}
                      >
                        Apply to {batchDestinations.length} selected platforms
                      </Button>
                    </div>
                    {batchDestinations.length > 0 && (
                      <p className="text-[11px] text-muted-foreground">
                        Applies to{" "}
                        {new Intl.ListFormat("en-IN").format(
                          batchDestinations.map((platform) => platforms[platform]),
                        )}
                        . Instagram uses Meta Business Suite handoff.
                      </p>
                    )}
                  </fieldset>
                )}
              </div>
            )}

            {/* Unified 9-Platform List */}
            <div className="space-y-2.5" aria-live="polite">
              {destinations.map((platform) => {
                const delivery = publication.find((item) => item.destination === platform);
                return (
                  <UnifiedDestinationCard
                    key={platform + ":" + (delivery?.status ?? "draft")}
                    job={job}
                    platform={platform}
                    delivery={delivery}
                    edit={edits[platform] ?? {}}
                    selected={selected.includes(platform)}
                    disabled={change.isPending || !status}
                    played={played}
                    busy={change.isPending}
                    expanded={Boolean(expanded[platform])}
                    initiallyManual={platform === "instagram" && instagramHandoffOpen}
                    onToggleExpand={() =>
                      setExpanded((current) => ({ ...current, [platform]: !current[platform] }))
                    }
                    onToggleSelect={() => {
                      setSelected((current) =>
                        current.includes(platform)
                          ? current.filter((id) => id !== platform)
                          : [...current, platform],
                      );
                      setConfirmed("");
                    }}
                    onUpdateEdit={(edit) => {
                      setEdits((current) => ({
                        ...current,
                        [platform]: { ...current[platform], ...edit },
                      }));
                      setConfirmed("");
                    }}
                    onOpenInstagramSchedule={
                      platform === "instagram"
                        ? () => {
                            setSelected((current) => current.filter((id) => id !== "instagram"));
                            setConfirmed("");
                            setInstagramHandoffOpen(true);
                          }
                        : undefined
                    }
                    onRunDeliveryAction={runDeliveryAction}
                    onRegenerateAiCopy={() =>
                      change.mutate({
                        request: { path: "/jobs/" + job.id + "/social-metadata" },
                        success: "AI social drafts queued.",
                      })
                    }
                    regeneratingAi={change.isPending}
                  />
                );
              })}
            </div>

            {/* Sticky Bottom Dispatch Bar */}
            {drafts.length > 0 && (
              <div className="sticky bottom-3 space-y-2.5 rounded-xl border bg-background/95 p-3.5 shadow-lg backdrop-blur">
                {approveBlocker && (
                  <p
                    role="status"
                    className="text-xs font-medium text-amber-600 dark:text-amber-400"
                  >
                    {approveBlocker}
                  </p>
                )}
                {hasSchedule && immediateDestinations.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    After approval, {new Intl.ListFormat("en-IN").format(immediateDestinations)}{" "}
                    will send immediately.
                  </p>
                )}
                <label className="flex items-start gap-2 text-xs">
                  <Checkbox
                    className="mt-0.5"
                    disabled={!canApprove || change.isPending}
                    checked={canApprove && signature === confirmed}
                    onCheckedChange={(checked) => setConfirmed(checked === true ? signature : "")}
                  />
                  <span>
                    I reviewed the video and approve the displayed copy, account, and timing for
                    each selected platform.
                  </span>
                </label>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    {drafts.length} {drafts.length === 1 ? "platform" : "platforms"} selected
                  </span>
                  <Button
                    disabled={!canApprove || signature !== confirmed || change.isPending}
                    onClick={() =>
                      change.mutate({
                        request: {
                          path: "/studio/" + job.id + "/approve",
                          body: {
                            archiveSha256: archive.sha256,
                            articleUrl: job.shortArticleUrl,
                            destinations: outbound,
                          },
                        },
                        success: hasSchedule
                          ? "Approval saved. Review the publishing schedules below."
                          : "Approved platforms queued. Follow the worker progress below.",
                      })
                    }
                  >
                    {change.isPending ? (
                      <>
                        <ProgressIcon /> Saving request…
                      </>
                    ) : hasSchedule ? (
                      "Approve selected and save schedule"
                    ) : (
                      <>
                        <Send className="mr-1.5 size-3.5" aria-hidden="true" />
                        Approve and send selected
                      </>
                    )}
                  </Button>
                </div>
                {change.isError && (
                  <p role="alert" className="text-xs text-destructive">
                    {change.error.message}
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

export function EditorialStudio() {
  const { csrf } = useAdminSession();
  const cache = useQueryClient();
  const navigate = useNavigate();
  const { job: jobId } = useSearch({ strict: false }) as { job?: string };
  const [studioTab, setStudioTab] = useState<"workspace" | "history" | "coverage">(
    jobId ? "workspace" : "workspace",
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [focus, setFocus] = useState<Platform>();
  const [params, setParams] = useState(new URLSearchParams());
  const [generationArticle, setGenerationArticle] = useState<Article>();
  const [generationOptions, setGenerationOptions] = useState<
    GenerationOptions & { revision: number }
  >();

  useEffect(() => {
    if (jobId) setStudioTab("workspace");
  }, [jobId]);

  const history = useQuery({
    queryKey: [...studioKey, "history", params.toString()],
    ...staticRead,
    queryFn: ({ signal }) => api<History>(videoBase + "/studio/history?" + params, { signal }),
  });
  const detail = useQuery({
    queryKey: [...studioKey, "job", jobId],
    enabled: Boolean(jobId),
    ...staticRead,
    queryFn: ({ signal }) =>
      api<{ data: StudioJob }>(videoBase + "/jobs/" + jobId + "?studio=1", { signal }),
  });
  const status = useQuery({
    queryKey: [...studioKey, "status", jobId],
    enabled: Boolean(jobId),
    ...staticRead,
    refetchIntervalInBackground: false,
    refetchInterval: (query) => {
      if (query.state.status === "error") return false;
      const job = query.state.data?.data;
      if (job?.active) return 3000;
      const due = job?.deliveries.flatMap((delivery) =>
        delivery.status === "scheduled" && delivery.scheduledAt
          ? [Date.parse(delivery.scheduledAt)]
          : [],
      );
      return due?.length
        ? Math.min(2_147_483_647, Math.max(5000, Math.min(...due) - Date.now()))
        : false;
    },
    queryFn: ({ signal }) =>
      api<{ data: Status }>(videoBase + "/studio/" + jobId + "/status", { signal }),
  });

  const live = status.data?.data;
  const prior = useRef<Status | undefined>(undefined);
  useEffect(() => {
    if (!live) return;
    const previous = prior.current;
    prior.current = live;
    if (previous?.id !== live.id) return;
    for (const delivery of live.deliveries) {
      const before = previous.deliveries.find((item) => item.destination === delivery.destination);
      if (
        before?.status === delivery.status ||
        activeStages.includes(delivery.status) ||
        delivery.status === "manual"
      )
        continue;
      const title = platforms[delivery.destination];
      if (delivery.status === "sent") toast.success(title + " published.");
      if (delivery.status === "failed")
        toast.error(title + " failed.", {
          description: delivery.lastError ?? "Check delivery history.",
        });
      if (delivery.status === "unconfirmed") toast.warning(title + " needs confirmation.");
    }
    if (
      (previous.archiveStatus !== live.archiveStatus && live.archiveStatus === "verified") ||
      (previous.metadataStatus !== live.metadataStatus &&
        ["ready", "failed"].includes(live.metadataStatus ?? "")) ||
      (previous.siteStatus !== live.siteStatus &&
        ["live", "withdrawn", "failed"].includes(live.siteStatus ?? ""))
    ) {
      void cache.invalidateQueries({ queryKey: [...studioKey, "job", live.id] });
    }
    if (previous.active && !live.active) {
      void cache.invalidateQueries({ queryKey: [...studioKey, "history"] });
      void cache.invalidateQueries({ queryKey: [...studioKey, "versions"] });
    }
  }, [cache, live]);

  async function refresh() {
    await Promise.all(
      ["job", "status", "history", "versions"].map((key) =>
        cache.invalidateQueries({ queryKey: [...studioKey, key] }),
      ),
    );
  }
  async function write<T>({ path, body }: Write) {
    return api<T>(videoBase + path, {
      method: "POST",
      headers: { "x-csrf-token": csrf, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  const stopGeneration = useMutation({
    mutationFn: (id: string) => write({ path: "/studio/" + id + "/abort" }),
    onSuccess: async () => {
      toast.success("Generation aborted. You can change the options and generate a new version.");
      await refresh();
    },
    onError: (error) => {
      toast.error(error.message);
      void refresh();
    },
  });

  const loadGenerationOptions = useMutation({
    mutationFn: async (job: StudioJob): Promise<GenerationOptions> => {
      const result = await api<{ data: Article[] }>(
        videoBase + "/articles?" + new URLSearchParams({ q: job.articleId }),
      );
      const article = result.data.find((item) => item.articleId === job.articleId);
      if (!article) throw new Error("This article is no longer available for video generation.");
      return { article, voice: job.voice, audioSpeed: job.audioSpeed ?? 0.94 };
    },
    onSuccess: (options) => {
      setGenerationArticle(options.article);
      setGenerationOptions((current) => ({ ...options, revision: (current?.revision ?? 0) + 1 }));
      setCreateOpen(true);
    },
    onError: (error) => toast.error(error.message),
  });

  function open(id: string, platform?: Platform) {
    setFocus(platform);
    setStudioTab("workspace");
    void navigate({ href: "/v2/editorial/studio?job=" + encodeURIComponent(id), replace: true });
  }

  const job = detail.data?.data;

  return (
    <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
      <Toaster richColors closeButton />

      {/* Studio Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold sm:text-4xl">Video Studio</h1>
          <p className="text-sm text-muted-foreground">
            Generate, review, schedule, and publish article videos across ReelCast and social
            channels.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-1.5 size-4" aria-hidden="true" />
          New video
        </Button>
      </div>

      {/* Create & Configure Modal */}
      <StudioCreateDialog
        key={generationOptions?.revision ?? 0}
        openDialog={createOpen}
        onOpenChange={setCreateOpen}
        initial={generationOptions}
        article={generationArticle}
        setArticle={setGenerationArticle}
        history={history.data}
        open={(id) => {
          open(id);
          void refresh();
        }}
        write={write}
        abort={(id) => stopGeneration.mutate(id)}
        aborting={stopGeneration.isPending}
      />

      {/* 3-Tab Studio Shell */}
      <Tabs
        value={studioTab}
        onValueChange={(value) => setStudioTab(value as "workspace" | "history" | "coverage")}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="workspace" className="gap-1.5">
              <Film className="size-4" aria-hidden="true" />
              Workspace
            </TabsTrigger>
            <TabsTrigger value="history" className="gap-1.5">
              <HistoryIcon className="size-4" aria-hidden="true" />
              Queue &amp; History
            </TabsTrigger>
            <TabsTrigger value="coverage" className="gap-1.5">
              <Newspaper className="size-4" aria-hidden="true" />
              Article Coverage
            </TabsTrigger>
          </TabsList>

          {studioTab !== "workspace" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                studioTab === "history"
                  ? void history.refetch()
                  : void cache.invalidateQueries({ queryKey: [...studioKey, "article-posts"] })
              }
            >
              <RefreshCw className="mr-1.5 size-3.5" aria-hidden="true" />
              Refresh
            </Button>
          )}
        </div>

        <TabsContent value="workspace" className="space-y-4">
          {jobId && (detail.isPending || status.isPending) && (
            <p role="status" className="text-sm text-muted-foreground">
              <ProgressIcon /> Loading video job…
            </p>
          )}
          {detail.isError && (
            <p role="alert" className="text-sm text-destructive">
              {detail.error.message}
            </p>
          )}
          {status.isError && (
            <p role="alert" className="text-sm text-destructive">
              {status.error.message}{" "}
              <button type="button" className="underline" onClick={() => void status.refetch()}>
                Reconnect status
              </button>
            </p>
          )}

          {job ? (
            <ReviewVideo
              key={job.id + ":" + job.archiveAssets?.video?.sha256}
              job={job}
              status={live}
              focus={focus}
              write={write}
              refresh={refresh}
              abort={(id) => stopGeneration.mutate(id)}
              aborting={stopGeneration.isPending}
              editOptions={() => {
                if (generationArticle?.articleId === job.articleId) {
                  setCreateOpen(true);
                } else {
                  loadGenerationOptions.mutate(job);
                }
              }}
              loadingOptions={loadGenerationOptions.isPending}
            />
          ) : !jobId ? (
            <div className="space-y-6">
              <div className="rounded-xl border bg-card p-5">
                <h2 className="mb-3 text-lg font-semibold">Create a video</h2>
                <CreateVideoForm
                  key={generationOptions?.revision ?? 0}
                  initial={generationOptions}
                  article={generationArticle}
                  setArticle={setGenerationArticle}
                  history={history.data}
                  open={(id) => {
                    open(id);
                    void refresh();
                  }}
                  write={write}
                  abort={(id) => stopGeneration.mutate(id)}
                  aborting={stopGeneration.isPending}
                />
              </div>
              {!!history.data?.data.length && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold">Recent Studio videos</h2>
                    <Button size="sm" variant="ghost" onClick={() => setStudioTab("history")}>
                      View all
                    </Button>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {history.data.data.slice(0, 6).map((row) => (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => open(row.id)}
                        className="flex flex-col justify-between gap-2 rounded-xl border bg-card p-3.5 text-left transition-colors hover:border-primary/50 hover:bg-muted/20"
                      >
                        <span className="line-clamp-2 text-sm font-medium leading-snug">
                          {row.title}
                        </span>
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>{dateText(row.createdAt)} IST</span>
                          <Badge variant="outline" className="text-[11px]">
                            {row.archiveStatus === "verified" ? "Ready" : row.status}
                          </Badge>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </TabsContent>

        <TabsContent value="history">
          <section aria-label="Publishing history" className="rounded-xl border bg-card p-4 sm:p-5">
            <VideoHistory
              history={history}
              params={params}
              onParams={setParams}
              open={open}
              jobId={jobId}
            />
          </section>
        </TabsContent>

        <TabsContent value="coverage">
          <section
            aria-label="Article posting coverage"
            className="space-y-4 rounded-xl border bg-card p-4 sm:p-5"
          >
            <ArticlePostingHistory />
          </section>
        </TabsContent>
      </Tabs>
    </main>
  );
}
