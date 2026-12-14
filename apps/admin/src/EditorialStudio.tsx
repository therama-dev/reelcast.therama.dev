import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Toaster, toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAdminSession } from "./AdminSession";
import { api } from "./queries";
import { PublishOnReelCast } from "./PublishOnReelCast";
import {
  appendLink,
  canAbortGeneration,
  destinations,
  scheduleUtc,
  schedulablePlatforms,
  platformAccount,
  platformDraft,
  platforms,
  type Platform,
  type StudioEdit,
  type StudioJob,
} from "./studio-platforms";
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

type Article = {
  articleId: string;
  title: string;
  publisher: string;
  articleUrl: string;
  imageUrl: string | null;
  summary: string | null;
};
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
type GenerationOptions = { article: Article; voice: string; audioSpeed: number };

const staticRead = { refetchOnWindowFocus: false, refetchOnReconnect: false } as const;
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

async function imageBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("The custom image could not be read."));
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1]);
    reader.readAsDataURL(file);
  });
}

function ImageInput({ onChange }: { onChange: (file?: File) => void }) {
  const [error, setError] = useState("");
  return (
    <label className="grid gap-1 text-sm">
      Custom image
      <input
        type="file"
        accept=".jpg,.jpeg,.png,.webp,.avif"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          const invalid =
            file &&
            (!/\.(avif|png|jpe?g|webp)$/i.test(file.name) ||
              file.size === 0 ||
              file.size > 20_000_000);
          if (invalid) event.currentTarget.value = "";
          setError(invalid ? "Choose a JPEG, PNG, WebP or AVIF up to 20 MB." : "");
          onChange(invalid ? undefined : file);
        }}
      />
      <span className="text-xs text-muted-foreground">Up to 20 MB and 20 megapixels</span>
      {error && (
        <span role="alert" className="text-destructive">
          {error}
        </span>
      )}
    </label>
  );
}

function CreateVideo({
  history,
  open,
  write,
  initial,
  article,
  setArticle,
  abort,
  aborting,
}: {
  history?: History;
  open: (id: string) => void;
  write: <T>(request: Write) => Promise<T>;
  initial?: GenerationOptions;
  article?: Article;
  setArticle: (article: Article) => void;
  abort: (id: string) => void;
  aborting: boolean;
}) {
  const [search, setSearch] = useState({ q: "", offset: 0 });
  const [voice, setVoice] = useState(initial?.voice ?? "");
  const [audioSpeed, setAudioSpeed] = useState(initial?.audioSpeed ?? 0.94);
  const [image, setImage] = useState<File>();
  const lastRequest = useRef<{ key: string; image?: File; id: string } | undefined>(undefined);
  const articles = useQuery({
    queryKey: [...studioKey, "search", search],
    enabled: Boolean(search.q),
    ...staticRead,
    queryFn: ({ signal }) =>
      api<{ data: Article[]; nextOffset: number | null }>(
        videoBase +
          "/articles?" +
          new URLSearchParams({ q: search.q, offset: String(search.offset) }),
        { signal },
      ),
  });
  const versions = useQuery({
    queryKey: [...studioKey, "versions", article?.articleId],
    enabled: Boolean(article),
    ...staticRead,
    queryFn: ({ signal }) =>
      api<History>(
        videoBase + "/studio/history?article=" + encodeURIComponent(article!.articleId),
        { signal },
      ),
  });
  const active = versions.data?.data.find((row) => ["queued", "running"].includes(row.status));
  const abortTarget = active ?? versions.data?.data.find(canAbortGeneration);
  const generate = useMutation({
    mutationFn: async () => {
      if (!article) throw new Error("Select an article.");
      const selectedVoice = voice || history?.defaultVoice;
      const key = article.articleId + ":" + selectedVoice + ":" + audioSpeed;
      if (lastRequest.current?.key !== key || lastRequest.current.image !== image) {
        lastRequest.current = { key, image, id: crypto.randomUUID() };
      }
      return write<{ data: { id: string } }>({
        path: "/articles/" + article.articleId + "/generate",
        body: {
          requestId: lastRequest.current.id,
          voice: selectedVoice,
          audioSpeed,
          ...(image ? { customImage: await imageBase64(image) } : {}),
        },
      });
    },
    onSuccess: ({ data }) => {
      lastRequest.current = undefined;
      toast.success("Video generation queued.");
      open(data.id);
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get("article") ?? "").trim();
    if (q === search.q && search.offset === 0) void articles.refetch();
    else setSearch({ q, offset: 0 });
  }
  return (
    <section aria-label="Create a video" className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
      <h2 className="text-xl font-semibold">Create a video</h2>
      <form className="flex flex-wrap gap-2" onSubmit={submit}>
        <Input
          aria-label="Search articles"
          name="article"
          type="search"
          required
          maxLength={2048}
          className="min-w-44 flex-1"
          placeholder="Article title, ID or URL"
          defaultValue={initial?.article.articleUrl}
        />
        <Button type="submit" variant="secondary">
          Search articles
        </Button>
      </form>
      {articles.isLoading && (
        <p role="status">
          <ProgressIcon /> Searching articles…
        </p>
      )}
      {articles.isError && (
        <p role="alert" className="text-destructive">
          {articles.error.message}
        </p>
      )}
      {articles.data?.data.length === 0 && <p>No matching articles.</p>}
      {!!articles.data?.data.length && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {articles.data.data.map((item) => (
            <li key={item.articleId}>
              <button
                type="button"
                aria-pressed={article?.articleId === item.articleId}
                disabled={generate.isPending}
                className="w-full rounded-md border p-3 text-left text-sm aria-pressed:bg-muted"
                onClick={() => {
                  if (article?.articleId === item.articleId) return;
                  setArticle(item);
                  setImage(undefined);
                  generate.reset();
                }}
              >
                <span className="block font-medium">{item.title}</span>
                <span className="text-muted-foreground">
                  {item.publisher}
                  {item.imageUrl ? "" : " · Custom image required"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        {search.offset > 0 && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setSearch({ ...search, offset: Math.max(0, search.offset - 15) })}
          >
            Previous results
          </Button>
        )}
        {articles.data?.nextOffset != null && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setSearch({ ...search, offset: articles.data!.nextOffset! })}
          >
            More results
          </Button>
        )}
      </div>
      {article && (
        <div className="grid gap-4 border-t pt-4 lg:grid-cols-2">
          <div className="space-y-2">
            <a
              href={article.articleUrl}
              target="_blank"
              rel="noreferrer"
              className="font-semibold underline"
            >
              {article.title}
            </a>
            {article.summary && (
              <p className="line-clamp-4 text-sm text-muted-foreground">{article.summary}</p>
            )}
            {versions.data?.data.length ? (
              <div className="space-y-1 text-sm">
                <h3 className="font-medium">Existing video versions</h3>
                {versions.data.data.map((row) => (
                  <Button
                    key={row.id}
                    size="sm"
                    variant="outline"
                    className="mr-2 h-auto whitespace-normal"
                    onClick={() => open(row.id)}
                  >
                    {row.archiveStatus === "verified"
                      ? "Review saved video"
                      : row.status === "cancelled"
                        ? "View aborted job"
                        : "Open " + row.status + " job"}{" "}
                    · {dateText(row.createdAt)} IST
                  </Button>
                ))}
              </div>
            ) : null}
          </div>
          <div className="space-y-3">
            <div className="flex flex-wrap gap-3">
              <label className="grid max-w-xs gap-1 text-sm">
                Narration voice
                <select
                  className={selectClass}
                  value={voice || history?.defaultVoice || ""}
                  disabled={generate.isPending}
                  onChange={(event) => setVoice(event.target.value)}
                >
                  {history?.voices.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid max-w-xs gap-1 text-sm">
                Audio speed
                <select
                  className={selectClass}
                  value={String(audioSpeed)}
                  disabled={generate.isPending}
                  onChange={(event) => setAudioSpeed(Number(event.target.value))}
                >
                  <option value="0.85">0.85x (Slower)</option>
                  <option value="0.94">0.94x (Default)</option>
                  <option value="1">1.00x (Normal)</option>
                  <option value="1.1">1.10x (Brisk)</option>
                  <option value="1.2">1.20x (Fast)</option>
                  <option value="1.3">1.30x (Faster)</option>
                  {![0.85, 0.94, 1, 1.1, 1.2, 1.3].includes(audioSpeed) && (
                    <option value={audioSpeed}>{audioSpeed.toFixed(2)}x</option>
                  )}
                </select>
              </label>
            </div>
            <ImageInput key={article.articleId} onChange={setImage} />
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={
                  !history?.enabled ||
                  (!article.imageUrl && !image) ||
                  generate.isPending ||
                  aborting ||
                  Boolean(active)
                }
                onClick={() => generate.mutate()}
              >
                {generate.isPending ? (
                  <>
                    <ProgressIcon /> Queueing video…
                  </>
                ) : (
                  "Generate video in Studio"
                )}
              </Button>
              {abortTarget && (
                <Button
                  variant="outline"
                  disabled={aborting || generate.isPending}
                  onClick={() => abort(abortTarget.id)}
                >
                  {aborting ? "Aborting…" : "Abort generation"}
                </Button>
              )}
            </div>
            {history && !history.enabled && <p className="text-sm">Video generation is paused.</p>}
            {generate.isError && (
              <p role="alert" className="text-sm text-destructive">
                {generate.error.message}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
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
    <label className="grid gap-1">
      {label}
      <Input
        type="datetime-local"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function PlatformPreview({
  job,
  platform,
  edit,
  update,
  selected,
  toggle,
  disabled,
  openInstagramSchedule,
}: {
  job: StudioJob;
  platform: Platform;
  edit: StudioEdit;
  update: (edit: StudioEdit) => void;
  selected: boolean;
  toggle: () => void;
  disabled: boolean;
  openInstagramSchedule?: () => void;
}) {
  const draft = platformDraft(job, platform, edit);
  const media = job.eligibility?.[platform];
  const account = platformAccount(job, platform);
  const scheduledAt = edit.scheduleTime === undefined ? null : scheduleUtc(edit.scheduleTime);
  return (
    <article className="min-w-0 space-y-3 rounded-lg border p-3">
      <label className="flex items-center gap-2 font-semibold">
        <input
          type="checkbox"
          checked={selected}
          disabled={disabled || (!!draft.blocked && !selected)}
          onChange={toggle}
        />
        {platforms[platform]}
        {platform === "instagram" && " · Publish now"}
      </label>
      <p className="break-all text-xs text-muted-foreground">{account.label}</p>
      {media && (
        <p className="text-xs text-muted-foreground">
          MP4 · {byteLabel(media.maxBytes)} · {media.minSeconds || 0}–{media.maxSeconds}s
        </p>
      )}
      {draft.blocked && <p className="text-sm text-muted-foreground">{draft.blocked}</p>}
      {openInstagramSchedule && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={openInstagramSchedule}
        >
          Schedule in Meta Business Suite
        </Button>
      )}
      {selected && (
        <fieldset disabled={disabled} className="min-w-0 space-y-2 text-sm">
          {"title" in draft && (
            <>
              <label className="grid gap-1">
                YouTube title
                <Input
                  value={draft.title}
                  onChange={(event) => update({ title: event.target.value })}
                />
              </label>
              <label className="grid gap-1">
                YouTube audience
                <select
                  className={selectClass}
                  value={draft.audience}
                  onChange={(event) => update({ audience: event.target.value })}
                >
                  <option value="">Choose an audience</option>
                  <option value="general">General audience</option>
                  <option value="children">Made for kids</option>
                </select>
              </label>
              <label className="grid gap-1">
                YouTube category
                <select
                  className={selectClass}
                  value={draft.categoryId}
                  onChange={(event) =>
                    update({ categoryId: event.target.value === "1" ? "1" : "24" })
                  }
                >
                  <option value="1">Film &amp; Animation</option>
                  <option value="24">Entertainment</option>
                </select>
              </label>
            </>
          )}
          <label className="grid gap-1">
            {platforms[platform]} caption or description
            <Textarea
              rows={3}
              value={draft.text}
              onChange={(event) => update({ text: event.target.value })}
            />
          </label>
          {"tags" in draft && (
            <label className="grid gap-1">
              {platform === "telegram" ? "Telegram hashtags" : "YouTube tags, one per line"}
              <Textarea
                rows={2}
                value={draft.tags}
                onChange={(event) => update({ tags: event.target.value })}
              />
            </label>
          )}
          {"detail" in draft && (
            <label className="grid gap-1">
              {detailLabels[platform as keyof typeof detailLabels]}
              <Input
                value={draft.detail}
                onChange={(event) => update({ detail: event.target.value })}
              />
            </label>
          )}
          <div className="space-y-1 rounded-md bg-muted/40 p-3">
            <p className="text-xs text-muted-foreground">
              Post preview · {draft.size}/{draft.max}{" "}
              {platform === "threads" || platform === "youtube" ? "bytes" : "characters"}
            </p>
            {"title" in draft && <p className="font-semibold">{draft.title?.trim()}</p>}
            <p className="whitespace-pre-wrap break-words">{draft.preview}</p>
            {"detail" in draft && draft.detail && <p className="text-xs">{draft.detail}</p>}
            {platform === "instagram" && (
              <p className="text-xs text-muted-foreground">
                Instagram may display the link as plain text.
              </p>
            )}
            {platform === "youtube" && (
              <p className="text-xs text-muted-foreground">
                Public after YouTube processes the video and verifies English captions.
              </p>
            )}
          </div>
          {schedulablePlatforms.has(platform) && (
            <div className="space-y-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={edit.scheduleTime !== undefined}
                  onChange={(event) =>
                    update({ scheduleTime: event.target.checked ? "" : undefined })
                  }
                />
                Schedule {platforms[platform]} for later
              </label>
              {edit.scheduleTime !== undefined && (
                <>
                  <PublishScheduleTime
                    label={platforms[platform] + " publish time (IST)"}
                    value={edit.scheduleTime}
                    onChange={(scheduleTime) => update({ scheduleTime })}
                  />
                  {scheduledAt ? (
                    <p className="text-xs text-muted-foreground">
                      Delivery starts at {dateText(scheduledAt)} IST.
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Choose a future time in India Standard Time.
                    </p>
                  )}
                </>
              )}
            </div>
          )}
          {!draft.valid && (
            <p className="text-destructive">
              Complete the required fields and check the platform limits.
            </p>
          )}
        </fieldset>
      )}
    </article>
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
  const [approvedCopy, setApprovedCopy] = useState("");
  const shortLink = job.shortArticleUrl;
  const ready = Boolean(
    played &&
    shortLink &&
    copy.trim() !== shortLink &&
    copy.split(/\s+/).includes(shortLink) &&
    copy.length <= 2200,
  );
  const approved = ready && approvedCopy === copy;
  return (
    <div className="space-y-2">
      <p>Upload the MP4 in Meta Business Suite and choose the Instagram publish time there.</p>
      <p className="whitespace-pre-wrap break-words">{copy}</p>
      {!ready && (
        <p className="text-xs text-muted-foreground">
          Play the saved video and check the caption and ReelCast link.
        </p>
      )}
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          disabled={!ready}
          checked={approved}
          onChange={(event) => setApprovedCopy(event.target.checked ? copy : "")}
        />
        I reviewed the video and approve this caption for Instagram scheduling.
      </label>
      {approved && (
        <div className="flex flex-wrap gap-3">
          <a className="underline" href={"/api/" + videoBase + "/studio/" + job.id + "/download"}>
            Download verified MP4
          </a>
          <button
            type="button"
            className="underline"
            onClick={() =>
              void navigator.clipboard
                .writeText(copy)
                .then(() => toast.success("Instagram caption copied."))
                .catch(() => toast.error("Could not copy the Instagram caption."))
            }
          >
            Copy Instagram caption
          </button>
          <a
            className="underline"
            href="https://business.facebook.com/latest/planner"
            target="_blank"
            rel="noreferrer"
          >
            Open Meta Business Suite
          </a>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Record the Instagram post link here once the Reel is live.
      </p>
    </div>
  );
}

function DeliveryPanel({
  job,
  delivery,
  platform,
  played,
  run,
  busy,
  initiallyOpen = false,
  draftEdit,
}: {
  job: StudioJob;
  delivery?: Delivery;
  platform: Platform;
  played: boolean;
  busy: boolean;
  initiallyOpen?: boolean;
  draftEdit?: StudioEdit;
  run: (destination: Platform, action: DeliveryAction, value?: string) => void;
}) {
  const [manual, setManual] = useState(initiallyOpen);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [schedule, setSchedule] = useState(false);
  const [time, setTime] = useState("");
  const scheduledAt = scheduleUtc(time);
  const missingLink = delivery?.status === "sent" && !delivery.postUrl;
  const terminal =
    !delivery ||
    ["failed", "unconfirmed", "private", "cancelled"].includes(delivery.status) ||
    missingLink;
  const postCopy = platformDraft(job, platform, draftEdit).preview;
  const nativeInstagram = platform === "instagram" && (!delivery || delivery.retryable);
  const accountUrl =
    platform === "mastodon" && platformAccount(job, platform).label.startsWith("https://")
      ? platformAccount(job, platform).label
      : uploadPages[platform];
  return (
    <article
      aria-label={platforms[platform] + " delivery"}
      className="space-y-2 rounded-md border p-3 text-sm"
    >
      <h4 className="font-semibold">{platforms[platform]}</h4>
      {delivery && <DeliverySummary delivery={delivery} />}
      {delivery?.history?.length ? (
        <details>
          <summary className="cursor-pointer">Stage and attempt history</summary>
          <ul className="space-y-1 pt-2 text-xs">
            {delivery.history.map((item) => (
              <li key={item.id}>
                {dateText(item.at)} IST · {stageText[item.stage] ?? item.stage}
                {item.attempt ? " · Attempt " + item.attempt : ""}
                {item.error ? " · " + item.error : ""}
              </li>
            ))}
          </ul>
        </details>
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
            onClick={() => run(platform, "schedule")}
          >
            Cancel schedule
          </Button>
          {schedulablePlatforms.has(platform) && (
            <Button
              size="sm"
              variant="outline"
              disabled={!played || busy}
              onClick={() => setSchedule(!schedule)}
            >
              Change time
            </Button>
          )}
        </div>
      )}
      {schedule &&
        schedulablePlatforms.has(platform) &&
        (delivery?.status === "scheduled" || delivery?.retryable) && (
          <div className="space-y-2 rounded-md bg-muted/30 p-2">
            <PublishScheduleTime
              label={platforms[platform] + " publish time (IST)"}
              value={time}
              onChange={setTime}
            />
            <Button
              size="sm"
              disabled={!played || busy || !scheduledAt}
              onClick={() => {
                if (scheduledAt)
                  run(
                    platform,
                    delivery.status === "scheduled" ? "schedule" : "retry-later",
                    scheduledAt,
                  );
              }}
            >
              {delivery.status === "scheduled" ? "Save new time" : "Approve scheduled retry"}
            </Button>
          </div>
        )}
      {terminal && (
        <>
          {!played && (
            <p className="text-xs text-muted-foreground">
              Play the video to enable delivery actions.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {delivery?.retryable && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!played || busy}
                  onClick={() => run(platform, "retry")}
                >
                  Retry saved copy
                </Button>
                {schedulablePlatforms.has(platform) && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!played || busy}
                    onClick={() => setSchedule(!schedule)}
                  >
                    Schedule saved copy
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setText(
                      (delivery.copy ?? postCopy)
                        .split(/\s+/)
                        .filter((word) => word !== job.shortArticleUrl && word !== job.articleUrl)
                        .join(" "),
                    );
                    setEditing(!editing);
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
                onClick={() => run(platform, "reconcile")}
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
          </div>
          {editing && (
            <div className="space-y-2 rounded-md bg-muted/30 p-2">
              <label className="grid gap-1">
                Revised copy
                <Textarea
                  value={text}
                  onChange={(event) => {
                    setText(event.target.value);
                    setConfirmed(false);
                  }}
                />
              </label>
              <p className="whitespace-pre-wrap break-words">
                {appendLink(text.trim(), job.shortArticleUrl ?? "")}
              </p>
              <label className="flex gap-2">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                />
                I approve sending this revised copy.
              </label>
              <Button
                size="sm"
                disabled={!played || busy || !confirmed || !text.trim()}
                onClick={() => run(platform, "retry", text.trim())}
              >
                Approve edited retry
              </Button>
            </div>
          )}
          {manual && (
            <div className="space-y-2 rounded-md bg-muted/30 p-2">
              {nativeInstagram ? (
                <InstagramScheduleHandoff
                  job={job}
                  copy={appendLink(delivery?.copy ?? postCopy, job.shortArticleUrl ?? "")}
                  played={played}
                />
              ) : (
                <>
                  <p>
                    {missingLink
                      ? "Find the existing post in the destination account and record its direct link."
                      : "Check for an existing post before uploading the verified MP4. Record the direct post link here."}
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <a
                      href={"/api/" + videoBase + "/studio/" + job.id + "/download"}
                      className="underline"
                    >
                      Download MP4
                    </a>
                    <a href={accountUrl} className="underline" target="_blank" rel="noreferrer">
                      Open {platforms[platform]}
                    </a>
                    <button
                      type="button"
                      className="underline"
                      onClick={() =>
                        void navigator.clipboard
                          .writeText(delivery?.copy ?? postCopy)
                          .then(() => toast.success("Post copy copied."))
                          .catch(() => toast.error("Could not copy the post text."))
                      }
                    >
                      Copy post text
                    </button>
                  </div>
                </>
              )}
              <label className="grid gap-1">
                Direct post URL
                <Input
                  type="url"
                  placeholder="https://…"
                  value={url}
                  onChange={(event) => {
                    setUrl(event.target.value);
                    setConfirmed(false);
                  }}
                />
              </label>
              <label className="flex gap-2">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                />
                I checked that the post is live on the intended account with this video and ReelCast
                article link.
              </label>
              <Button
                size="sm"
                disabled={!played || busy || !confirmed || !url.trim() || !job.shortArticleUrl}
                onClick={() => run(platform, "manual", url.trim())}
              >
                Record manual post
              </Button>
            </div>
          )}
        </>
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
  status: Status | undefined;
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
  const [selected, setSelected] = useState<Platform[]>([]);
  const [edits, setEdits] = useState<Partial<Record<Platform, StudioEdit>>>({});
  const [batchScheduleTime, setBatchScheduleTime] = useState("");
  const [confirmed, setConfirmed] = useState("");
  const [retryImage, setRetryImage] = useState<File>();
  const [manualPlatform, setManualPlatform] = useState<Platform | "">("");
  const [openInstagramHandoff, setOpenInstagramHandoff] = useState(false);
  const archive = job.archiveAssets?.video;
  const transcript = useQuery({
    queryKey: [...studioKey, "transcript", job.id, job.archiveAssets?.manifest?.sha256],
    enabled: Boolean(archive && job.archiveAssets?.manifest),
    ...staticRead,
    queryFn: ({ signal }) =>
      api<{ data: string }>(videoBase + "/jobs/" + job.id + "/reelcast/preview/transcript", {
        signal,
      }),
  });
  const publication = status?.deliveries ?? [];
  const known = new Set(publication.map((item) => item.destination));
  const drafts = selected
    .filter((id) => !known.has(id))
    .map((destination) => {
      const edit = edits[destination];
      const draft = platformDraft(job, destination, edit);
      const scheduleTime = schedulablePlatforms.has(destination) ? edit?.scheduleTime : undefined;
      const scheduledAt = scheduleTime === undefined ? null : scheduleUtc(scheduleTime);
      return {
        destination,
        ...draft,
        scheduledAt,
        valid: draft.valid && (scheduleTime === undefined || scheduledAt !== null),
      };
    });
  const outbound = drafts.map(({ destination, copy, scheduledAt }) => ({
    destination,
    copy: { ...copy, ...(scheduledAt ? { scheduledAt } : {}) },
  }));
  const hasSchedule = drafts.some(({ scheduledAt }) => scheduledAt);
  const batchDestinations = drafts
    .map(({ destination }) => destination)
    .filter((destination) => schedulablePlatforms.has(destination));
  const immediateDestinations = drafts
    .filter(({ scheduledAt, valid, blocked }) => !scheduledAt && valid && !blocked)
    .map(({ destination }) => platforms[destination]);
  const signature = JSON.stringify({ hash: archive?.sha256, url: job.shortArticleUrl, outbound });
  const canApprove = Boolean(
    archive &&
    job.shortArticleUrl &&
    played &&
    drafts.length &&
    drafts.every((draft) => draft.valid && !draft.blocked),
  );
  const change = useMutation({
    mutationFn: async ({ request }: { request: Write; success: string }) =>
      write<{ data?: { state?: string } }>(request),
    onSuccess: async (response, { success }) => {
      if (response.data?.state === "needs-review")
        toast.info(
          "The provider could not verify the post. Check the destination and record its permalink.",
        );
      else toast.success(success);
      await refresh();
    },
    onError: (error) => toast.error(error.message),
  });
  const restart = useMutation({
    mutationFn: async () => {
      if (!status) return;
      const failed = status.status === "failed";
      return write({
        path: "/jobs/" + job.id + (failed ? "/retry" : "/archive/retry"),
        body: {
          attempt: failed ? status.attemptCount : status.archiveAttemptCount,
          ...(failed && retryImage ? { customImage: await imageBase64(retryImage) } : {}),
        },
      });
    },
    onSuccess: async () => {
      toast.success("Retry queued.");
      await refresh();
    },
    onError: (error) => toast.error(error.message),
  });
  const run = (destination: Platform, action: DeliveryAction, value?: string) => {
    if (!archive || (!played && !(action === "schedule" && value === undefined))) return;
    const archiveSha256 = archive.sha256;
    const common = { destination, archiveSha256 };
    if (action === "retry" || action === "retry-later")
      change.mutate({
        request: {
          path: "/jobs/" + job.id + "/delivery/retry",
          body: {
            ...common,
            ...(action === "retry-later"
              ? { scheduledAt: value }
              : value
                ? { text: value, articleUrl: job.shortArticleUrl }
                : {}),
          },
        },
        success:
          action === "retry-later"
            ? platforms[destination] + " retry scheduled."
            : platforms[destination] + " retry queued.",
      });
    else if (action === "schedule")
      change.mutate({
        request: {
          path: "/studio/" + job.id + "/schedule",
          body: { ...common, scheduledAt: value ?? null },
        },
        success: platforms[destination] + (value ? " schedule updated." : " schedule cancelled."),
      });
    else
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
  };
  const targetPanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus && status?.id === job.id) targetPanel.current?.scrollIntoView?.({ block: "nearest" });
  }, [focus, job.id, status?.id]);
  return (
    <>
      <section aria-label="Video review" className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
        <div>
          <h2 className="text-xl font-semibold">{job.title}</h2>
          {job.shortArticleUrl && (
            <a
              className="break-all text-sm underline"
              href={job.shortArticleUrl}
              target="_blank"
              rel="noreferrer"
            >
              {job.shortArticleUrl}
            </a>
          )}
        </div>
        {status && (
          <div role="status" className="rounded-md bg-muted/40 p-3 text-sm">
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
                      ? "Verified in Nextcloud"
                      : status.archiveStatus === "failed"
                        ? "Nextcloud archive failed"
                        : "Saving and verifying in Nextcloud"}
            {status.attemptCount > 0 && " · Render attempt " + status.attemptCount}
            {status.updatedAt && (
              <span className="block text-xs text-muted-foreground">
                {dateText(status.updatedAt)} IST
              </span>
            )}
          </div>
        )}
        {status && canAbortGeneration(status) && (
          <Button variant="outline" disabled={aborting} onClick={() => abort(job.id)}>
            {aborting ? "Aborting…" : "Abort generation"}
          </Button>
        )}
        {status?.status === "cancelled" && (
          <Button variant="outline" disabled={loadingOptions} onClick={editOptions}>
            Change options and regenerate
          </Button>
        )}
        {(status?.lastError || status?.archiveError) && (
          <p role="alert" className="text-sm text-destructive">
            {status.lastError ?? status.archiveError}
          </p>
        )}
        {(status?.status === "failed" || status?.archiveStatus === "failed") && (
          <div className="space-y-2">
            {status.status === "failed" && <ImageInput onChange={setRetryImage} />}
            <Button variant="outline" disabled={restart.isPending} onClick={() => restart.mutate()}>
              {status.status === "failed" ? "Retry generation" : "Retry Nextcloud archive"}
            </Button>
          </div>
        )}
        {archive && (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,18rem)_1fr]">
            <video
              controls
              playsInline
              preload="none"
              aria-label="Saved video preview"
              className="max-h-[65vh] w-full rounded-md bg-black"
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
            <div className="space-y-3">
              {job.artifact && (
                <p className="text-sm text-muted-foreground">
                  {job.artifact.duration.toFixed(1)} seconds ·{" "}
                  {(job.artifact.bytes / 1024 / 1024).toFixed(2)} MiB
                </p>
              )}
              <p className="text-sm">
                {played
                  ? "Playback reviewed for this video version."
                  : "Play the saved video to enable approval."}
              </p>
              {playError && (
                <p role="alert" className="text-destructive">
                  Could not load the saved video. Reload the preview and try again.
                </p>
              )}
              {transcript.data && (
                <details>
                  <summary className="cursor-pointer text-sm underline">English transcript</summary>
                  <p className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap text-sm">
                    {transcript.data.data}
                  </p>
                </details>
              )}
              {transcript.isError && (
                <p role="alert" className="text-sm text-destructive">
                  {transcript.error.message}
                </p>
              )}
              <a
                href={"/api/" + videoBase + "/studio/" + job.id + "/download"}
                className="text-sm underline"
              >
                Download verified MP4
              </a>
            </div>
          </div>
        )}
      </section>
      {archive && (
        <>
          <section
            aria-label="Social platform previews"
            className="space-y-4 rounded-xl border bg-card p-4 sm:p-5"
          >
            <h3 className="text-xl font-semibold">Review and publish</h3>
            {job.socialMetadata?.enabled &&
              ["missing", "failed"].includes(job.socialMetadata.status) && (
                <Button
                  variant="outline"
                  disabled={change.isPending}
                  onClick={() =>
                    change.mutate({
                      request: { path: "/jobs/" + job.id + "/social-metadata" },
                      success: "Social drafts queued.",
                    })
                  }
                >
                  {job.socialMetadata.status === "failed"
                    ? "Retry social drafts"
                    : "Generate social drafts"}
                </Button>
              )}
            {["queued", "running"].includes(status?.metadataStatus ?? "") && (
              <p role="status">
                <ProgressIcon /> Preparing social drafts…
              </p>
            )}
            {job.socialMetadata?.lastError && (
              <p className="text-sm text-destructive">{job.socialMetadata.lastError}</p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {destinations
                .filter((id) => !known.has(id))
                .map((platform) => (
                  <PlatformPreview
                    key={platform}
                    job={job}
                    platform={platform}
                    edit={edits[platform] ?? {}}
                    selected={selected.includes(platform)}
                    disabled={change.isPending || !status}
                    openInstagramSchedule={
                      platform === "instagram"
                        ? () => {
                            setSelected((current) => current.filter((id) => id !== "instagram"));
                            setConfirmed("");
                            setManualPlatform("instagram");
                            setOpenInstagramHandoff(true);
                            targetPanel.current?.scrollIntoView?.({ block: "start" });
                          }
                        : undefined
                    }
                    toggle={() => {
                      setSelected((current) =>
                        current.includes(platform)
                          ? current.filter((id) => id !== platform)
                          : [...current, platform],
                      );
                      setConfirmed("");
                    }}
                    update={(edit) => {
                      setEdits((current) => ({
                        ...current,
                        [platform]: { ...current[platform], ...edit },
                      }));
                      setConfirmed("");
                    }}
                  />
                ))}
            </div>
            {batchDestinations.length > 1 && (
              <fieldset
                disabled={change.isPending || !status}
                className="space-y-2 rounded-md border px-3 pb-3 text-sm"
              >
                <legend className="px-1 font-medium">Shared publishing schedule</legend>
                <div className="flex flex-wrap items-end gap-2">
                  <PublishScheduleTime
                    label="Shared publish time (IST)"
                    value={batchScheduleTime}
                    onChange={setBatchScheduleTime}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!scheduleUtc(batchScheduleTime)}
                    onClick={() => {
                      if (!scheduleUtc(batchScheduleTime)) return;
                      setEdits((current) => {
                        const next = { ...current };
                        for (const platform of batchDestinations) {
                          next[platform] = { ...next[platform], scheduleTime: batchScheduleTime };
                        }
                        return next;
                      });
                      setConfirmed("");
                      toast.success("Shared time applied to the selected platforms.");
                    }}
                  >
                    Apply to {batchDestinations.length} selected platforms
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {new Intl.ListFormat("en-IN").format(
                    batchDestinations.map((platform) => platforms[platform]),
                  )}
                  . You can change individual times in the platform cards.
                </p>
              </fieldset>
            )}
            {hasSchedule && immediateDestinations.length > 0 && (
              <p className="text-sm text-muted-foreground">
                After approval, {new Intl.ListFormat("en-IN").format(immediateDestinations)} will
                send immediately.
              </p>
            )}
            {!!drafts.length && (
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  disabled={!canApprove || change.isPending}
                  checked={canApprove && signature === confirmed}
                  onChange={(event) => setConfirmed(event.target.checked ? signature : "")}
                />
                I reviewed the video and approve the displayed copy, account, and timing for each
                selected platform.
              </label>
            )}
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
                "Approve and send selected"
              )}
            </Button>
            {change.isError && (
              <p role="alert" className="text-sm text-destructive">
                {change.error.message}
              </p>
            )}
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
                onChange={refresh}
              />
            )}
          </section>
          <section
            aria-label="Live delivery progress"
            ref={targetPanel}
            className="space-y-3 rounded-xl border bg-card p-4 sm:p-5"
          >
            <h3 className="text-xl font-semibold">Delivery progress and recovery</h3>
            <div className="grid gap-2 sm:grid-cols-2" aria-live="polite">
              {publication.map((delivery) => (
                <DeliveryPanel
                  key={delivery.destination + ":" + delivery.status}
                  job={job}
                  delivery={delivery}
                  platform={delivery.destination}
                  played={played}
                  run={run}
                  busy={change.isPending}
                />
              ))}
            </div>
            {destinations.some((id) => !known.has(id)) && (
              <label className="grid max-w-xs gap-1 text-sm">
                Share manually
                <select
                  className={selectClass}
                  value={manualPlatform}
                  onChange={(event) => {
                    setOpenInstagramHandoff(false);
                    setManualPlatform(event.target.value as Platform | "");
                  }}
                >
                  <option value="">Choose a platform</option>
                  {destinations
                    .filter((id) => !known.has(id))
                    .map((id) => (
                      <option key={id} value={id}>
                        {platforms[id]}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {manualPlatform && !known.has(manualPlatform) && (
              <DeliveryPanel
                key={manualPlatform + ":" + openInstagramHandoff}
                job={job}
                platform={manualPlatform}
                played={played}
                run={run}
                busy={change.isPending}
                initiallyOpen={openInstagramHandoff}
                draftEdit={edits[manualPlatform]}
              />
            )}
          </section>
        </>
      )}
    </>
  );
}

export function EditorialStudio() {
  const { csrf } = useAdminSession();
  const cache = useQueryClient();
  const navigate = useNavigate();
  const { job: jobId } = useSearch({ strict: false }) as { job?: string };
  const [focus, setFocus] = useState<Platform>();
  const [params, setParams] = useState(new URLSearchParams());
  const [tab, setTab] = useState<"videos" | "articles">("videos");
  const [generationArticle, setGenerationArticle] = useState<Article>();
  const [generationOptions, setGenerationOptions] = useState<
    GenerationOptions & { revision: number }
  >();
  const createPanel = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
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
      createPanel.current?.scrollIntoView?.({ block: "start" });
    },
    onError: (error) => toast.error(error.message),
  });
  function open(id: string, platform?: Platform) {
    setFocus(platform);
    void navigate({ href: "/v2/editorial/studio?job=" + encodeURIComponent(id), replace: true });
    panel.current?.scrollIntoView?.({ block: "start" });
  }
  const job = detail.data?.data;
  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6">
      <Toaster richColors closeButton />
      <h1 className="font-display text-3xl font-semibold sm:text-4xl">Video Studio</h1>
      <div ref={createPanel} className="scroll-mt-16">
        <CreateVideo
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
      <div ref={panel} className="scroll-mt-16 space-y-4">
        {jobId && (detail.isPending || status.isPending) && (
          <p role="status">
            <ProgressIcon /> Loading video job…
          </p>
        )}
        {detail.isError && (
          <p role="alert" className="text-destructive">
            {detail.error.message}
          </p>
        )}
        {status.isError && (
          <p role="alert" className="text-destructive">
            {status.error.message}{" "}
            <button type="button" className="underline" onClick={() => void status.refetch()}>
              Reconnect status
            </button>
          </p>
        )}
        {job && (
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
                createPanel.current?.scrollIntoView?.({ block: "start" });
              } else {
                loadGenerationOptions.mutate(job);
              }
            }}
            loadingOptions={loadGenerationOptions.isPending}
          />
        )}
      </div>
      <section
        aria-label="Publishing history"
        className="space-y-4 rounded-xl border bg-card p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Publishing history</h2>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              tab === "videos"
                ? void history.refetch()
                : void cache.invalidateQueries({ queryKey: [...studioKey, "article-posts"] })
            }
          >
            Refresh history
          </Button>
        </div>
        <div className="flex gap-2" aria-label="Publishing history view">
          <Button
            variant={tab === "videos" ? "secondary" : "ghost"}
            aria-pressed={tab === "videos"}
            onClick={() => setTab("videos")}
          >
            Video deliveries
          </Button>
          <Button
            variant={tab === "articles" ? "secondary" : "ghost"}
            aria-pressed={tab === "articles"}
            onClick={() => setTab("articles")}
          >
            Article posts
          </Button>
        </div>
        {tab === "videos" ? (
          <VideoHistory
            history={history}
            params={params}
            onParams={setParams}
            open={open}
            jobId={jobId}
          />
        ) : (
          <ArticlePostingHistory />
        )}
      </section>
    </main>
  );
}
