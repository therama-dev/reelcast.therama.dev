import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAdminSession } from "./AdminSession";
import { api } from "./queries";
import { ReelCastMetaReels, metaReelsActive, type ReelReview } from "./ReelCastMetaReels";
import { PublishOnReelCast, publishingInProgress, type ReelCastPublishing } from "./PublishOnReelCast";
import { VideoTelegramTest, type TelegramVideoTest } from "./VideoTelegramTest";
import { VideoTelegramPublishing, type TelegramChannel, type TelegramHistory, type TelegramPublishing,
  telegramActive, telegramStatusLabel } from "./VideoTelegramPublishing";

import { YoutubeShortsTest, youtubeTestActive, type YoutubeTest } from "./YoutubeShortsTest";

import { SocialUploadReview, socialUploadsActive, type SocialUpload } from "./SocialUploadReview";

const base = "v2/editorial/videos";
const jobsKey = ["admin", "editorial-videos", "jobs"] as const;
const archiveLabel = { pending: "Waiting for Nextcloud", archiving: "Saving to Nextcloud",
  failed: "Nextcloud archive failed", verified: "Verified in Nextcloud" } as const;
const sourceLabel = { editorial_body: "Original ReelCast article", publisher_article: "Original publisher article",
  publisher_description: "Original publisher description" } as const;
const metadataSourceLabel = { editorial_body: "Original ReelCast article", publisher_text: "Retrieved publisher article text",
  publisher_description: "Publisher description" } as const;
const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const stageLabel = {
  script: "Writing script",
  narration: "Generating narration and captions",
  render: "Rendering video",
  validation: "Validating video",
};
const statusLabel = { queued: "Queued", running: "In progress", completed: "Complete", failed: "Failed" };

type Article = {
  articleId: string; title: string; publisher: string; articleUrl: string; imageUrl: string | null; summary: string | null;
};
type Voice = { id: string; label: string };
type Job = {
  id: string; articleId: string; title: string; voice?: string; status: keyof typeof statusLabel; stage: keyof typeof stageLabel;
  attemptCount: number; lastError: string | null; createdAt: string; finishedAt: string | null;
  claudeModel: string | null; promptVersion: string | null;
  artifact: { path: string; bytes: number; duration: number; timedWords: number } | null;
  archiveStatus: keyof typeof archiveLabel; archiveAttemptCount: number;
  archiveError: string | null; archiveVerifiedAt: string | null;
  telegramPublication?: TelegramHistory | null;
};
const destinationLabels: Record<string, string> = {
  reelcast: "ReelCast", telegram: "Telegram", instagram: "Instagram Reels", facebook: "Facebook Reels",
  youtube: "YouTube Shorts", threads: "Threads", discord: "Discord", slack: "Slack", mastodon: "Mastodon",
};

type MediaEligibility = { eligible: boolean; reason: string | null; maxBytes: number; minSeconds: number; maxSeconds: number };

type SocialMetadataReview = {
  enabled: boolean; status: "missing" | "queued" | "running" | "ready" | "failed";
  sourceBasis: keyof typeof metadataSourceLabel | null; sourceTruncated: boolean | null; lastError: string | null;
  provider?: "claude" | "gemini" | null; model?: string | null;
  drafts: {
    telegram: { caption: string; hashtags: string[] };
    instagram: { text: string };
    facebook: { text: string };
  } | null;
};
type JobDetails = Job & {
  socialMetadata?: SocialMetadataReview | null;
  script: { segments: { text: string }[]; sourceBasis?: keyof typeof sourceLabel } | null;
  archiveAssets: Record<string, { path: string; bytes: number; sha256: string }> | null;
  telegramTest?: TelegramVideoTest | null;
  telegramChannel?: TelegramChannel | null;
  telegram?: TelegramPublishing;
  reelcast?: ReelCastPublishing | null;
  metaReels?: ReelReview[] | null;
  reelCaptionLimit?: number;
  youtubeTest?: YoutubeTest | null;
  socialUploads?: SocialUpload[] | null;
  shortArticleUrl?: string | null;
  eligibility?: Record<string, MediaEligibility> | null;
};
type History = {
  data: Job[]; nextCursor: string | null; enabled: boolean; archiveEnabled: boolean;
  voices?: Voice[]; defaultVoice?: string;
};

function isGenerating(job?: Job) {
  return job?.status === "queued" || job?.status === "running";
}

function isActive(job: Job | undefined, archiveEnabled: boolean | undefined) {
  return isGenerating(job) || (archiveEnabled && job?.status === "completed" &&
    (job.archiveStatus === "pending" || job.archiveStatus === "archiving"));
}

function CustomVideoImage({ file, onChange }: { file?: File; onChange: (file?: File) => void }) {
  const [error, setError] = useState<string>();
  return <div className="space-y-1 text-sm">
    <label className="grid gap-1">
      Upload custom image
      <input type="file" accept=".jpg,.jpeg,.png,.webp,.avif" onChange={(event) => {
        const input = event.currentTarget;
        const selected = input.files?.[0];
        const invalid = selected && (selected.size === 0 || selected.size > 20_000_000 ||
          !/\.(?:jpe?g|png|webp|avif)$/i.test(selected.name));
        if (invalid) input.value = "";
        setError(invalid ? "Choose a JPEG, PNG, WebP or AVIF up to 20 MB." : undefined);
        onChange(invalid ? undefined : selected);
      }} />
    </label>
    {file && <p className="break-all text-muted-foreground">{file.name} will be used for this video.</p>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
  </div>;
}

function imageBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("The image could not be read. Choose it again."));
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1]);
    reader.readAsDataURL(file);
  });
}

export function EditorialVideos() {
  const { csrf } = useAdminSession();
  const cache = useQueryClient();
  const [search, setSearch] = useState({ q: "", offset: 0 });
  const [article, setArticle] = useState<Article>();
  const [voice, setVoice] = useState<string>();
  const [audioSpeed, setAudioSpeed] = useState<number>(0.94);
  const [customImage, setCustomImage] = useState<File>();
  const [retryImage, setRetryImage] = useState<{ jobId: string; file?: File }>();
  const [reviewedVersion, setReviewedVersion] = useState<string>();
  const [before, setBefore] = useState<string>();
  const navigate = useNavigate();
  const { job: jobId } = useSearch({ strict: false }) as { job?: string };

  function openJob(id: string) {
    setReviewedVersion(undefined);
    void navigate({ href: "/v2/editorial/videos?job=" + encodeURIComponent(id), replace: true });
  }

  const articles = useQuery({
    queryKey: ["admin", "editorial-videos", "articles", search],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ offset: String(search.offset) });
      if (search.q) params.set("q", search.q);
      return api<{ data: Article[]; nextOffset: number | null }>(base + "/articles?" + params, { signal });
    },
  });
  const history = useQuery({
    queryKey: [...jobsKey, "list", before],
    queryFn: ({ signal }) => api<History>(base + "/jobs" + (before ? "?before=" + before : ""), { signal }),
    refetchInterval: (query) => query.state.data?.data.some((job) =>
      isActive(job, query.state.data?.archiveEnabled) || telegramActive(job.telegramPublication)) ? 3000 : false,
  });
  const details = useQuery({
    queryKey: [...jobsKey, "detail", jobId],
    queryFn: ({ signal }) => api<{ data: JobDetails }>(base + "/jobs/" + jobId, { signal }),
    enabled: Boolean(jobId),
    refetchInterval: (query) => {
      const data = query.state.data?.data;
      const status = data?.telegramTest?.approval?.status;
      const metadata = data?.socialMetadata;
      const metadataActive = metadata?.enabled && (metadata.status === "queued" || metadata.status === "running");
      return metadataActive || isActive(data, history.data?.archiveEnabled) || status === "queued" || status === "sending" || telegramActive(data?.telegram?.publication) || publishingInProgress(data?.reelcast) || metaReelsActive(data?.metaReels) || youtubeTestActive(data?.youtubeTest) || socialUploadsActive(data?.socialUploads) ? 3000 : false;
    },
  });
  const write = useMutation({
    mutationFn: async ({ path, values, image }: { path: string; values: Record<string, string | number>; image?: File }) =>
      api<{ data: Job }>(base + path, {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ ...values, ...(image ? { customImage: await imageBase64(image) } : {}) }),
      }),
    onSuccess: async ({ data }) => {
      openJob(data.id);
      setBefore(undefined);
      await cache.invalidateQueries({ queryKey: jobsKey });
    },
  });

  const generateMetadata = useMutation({
    mutationFn: (id: string) => api(base + "/jobs/" + encodeURIComponent(id) + "/social-metadata", {
      method: "POST", headers: { "x-csrf-token": csrf },
    }),
    onSuccess: (_, id) => cache.invalidateQueries({ queryKey: [...jobsKey, "detail", id] }),
  });

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("article");
    setSearch({ q: typeof value === "string" ? value.trim() : "", offset: 0 });
  }

  const selectedVoice = voice ?? history.data?.defaultVoice;
  const voices = history.data?.voices ?? [];

  function start() {
    if (!article || (!article.imageUrl && !customImage) || write.isPending) return;
    const lastRequest = write.variables?.path === "/articles/" + article.articleId + "/generate"
      && write.variables?.values.voice === selectedVoice && write.variables?.values.audioSpeed === audioSpeed && write.variables?.image === customImage && write.isError ? write.variables : null;
    write.mutate(lastRequest || {
      path: "/articles/" + article.articleId + "/generate",
      image: customImage,
      values: { requestId: crypto.randomUUID(), ...(selectedVoice ? { voice: selectedVoice } : {}), audioSpeed },
    });
  }

  const job = details.data?.data;
  const drafts = job?.socialMetadata?.drafts;
  const previewSha = job?.archiveAssets?.video?.sha256;
  const previewVersion = job && previewSha ? job.id + ":" + previewSha : undefined;
  const activeArticle = !before && history.data?.data.some((item) => item.articleId === article?.articleId && isGenerating(item));

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6">
      <header>
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">Videos</h1>
        <p className="mt-1 text-sm text-muted-foreground">Generate an English video from an article and check its render history.</p>
      </header>
      {history.data?.enabled === false && <p className="rounded-lg border p-3 text-sm" role="status">Video generation is disabled. Existing jobs are available below.</p>}
      {write.isError && <p className="text-sm text-destructive" role="alert">{write.error.message}</p>}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section aria-labelledby="video-select" className="space-y-4 rounded-xl border bg-card p-4">
          <h2 id="video-select" className="text-lg font-semibold">Select an article</h2>
          <form onSubmit={submitSearch} className="flex flex-wrap gap-2">
            <Input aria-label="Title, article ID, or URL" name="article" type="search"
              placeholder="Title, article ID, or URL" maxLength={2048} className="min-w-48 flex-1" />
            <Button type="submit" variant="secondary">Search</Button>
          </form>
          {articles.isPending && <p role="status" className="text-sm text-muted-foreground">Loading articles…</p>}
          {articles.isError && <p role="alert" className="text-sm text-destructive">{articles.error.message}</p>}
          {articles.data?.data.length === 0 && <p className="text-sm text-muted-foreground">No matching articles.</p>}
          <ul className="max-h-72 divide-y overflow-auto">
            {articles.data?.data.map((item) => (
              <li key={item.articleId}>
                <button type="button" aria-pressed={article?.articleId === item.articleId}
                  className="block w-full rounded-sm p-2 text-left text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-pressed:bg-muted"
                  onClick={() => { if (article?.articleId !== item.articleId) setCustomImage(undefined); setArticle(item); if (!write.isPending) write.reset(); }}>
                  <span className="block font-medium">{item.title}</span>
                  <span className="block text-muted-foreground">{item.publisher}{item.imageUrl ? "" : " · Needs an image"}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            {search.offset > 0 && <Button size="sm" variant="outline" onClick={() =>
              setSearch({ ...search, offset: Math.max(0, search.offset - 15) })}>Previous articles</Button>}
            {articles.data?.nextOffset != null && <Button size="sm" variant="outline" onClick={() =>
              setSearch({ ...search, offset: articles.data?.nextOffset ?? 0 })}>More articles</Button>}
          </div>
          {article && <div className="space-y-3 border-t pt-4">
            <div className="flex items-start gap-3">
              {article.imageUrl && <img src={article.imageUrl} alt="" width={72} height={85}
                className="h-[85px] w-[72px] shrink-0 rounded-md object-cover" referrerPolicy="no-referrer" />}
              <div className="min-w-0 space-y-1">
                <a href={article.articleUrl} className="font-semibold hover:underline">{article.title}</a>
                {article.summary && <p className="line-clamp-4 text-sm text-muted-foreground">{article.summary}</p>}
                {!article.imageUrl && <p className="text-sm text-muted-foreground">This article needs a usable image.</p>}
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              {voices.length > 0 && <label className="grid max-w-xs gap-1 text-sm">
                Narration voice
                <select value={selectedVoice} disabled={write.isPending}
                  className="rounded-md border bg-background px-3 py-2"
                  onChange={(event) => setVoice(event.currentTarget.value)}>
                  {voices.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                </select>
              </label>}
              <label className="grid max-w-xs gap-1 text-sm">
                Audio speed
                <select value={String(audioSpeed)} disabled={write.isPending}
                  className="rounded-md border bg-background px-3 py-2"
                  onChange={(event) => setAudioSpeed(Number(event.currentTarget.value))}>
                  <option value="0.85">0.85x (Slower)</option>
                  <option value="0.94">0.94x (Default)</option>
                  <option value="1">1.00x (Normal)</option>
                  <option value="1.1">1.10x (Brisk)</option>
                  <option value="1.2">1.20x (Fast)</option>
                  <option value="1.3">1.30x (Faster)</option>
                </select>
              </label>
            </div>
            <p className="text-xs text-muted-foreground">
              Up to 180 seconds, depending on the article. JPEG, PNG, WebP or AVIF image up to 20 MB.
            </p>
            <CustomVideoImage key={article.articleId} file={customImage} onChange={setCustomImage} />
            <Button onClick={start} disabled={(!article.imageUrl && !customImage) || !history.data?.enabled || write.isPending || activeArticle}>
              {activeArticle ? "Generation in progress" : "Generate video"}
            </Button>
          </div>}
        </section>
        <section aria-labelledby="video-history" className="space-y-4 rounded-xl border bg-card p-4">
          <h2 id="video-history" className="text-lg font-semibold">Job history</h2>
          {history.isPending && <p role="status" className="text-sm text-muted-foreground">Loading jobs…</p>}
          {history.isError && <p role="alert" className="text-sm text-destructive">{history.error.message}</p>}
          {history.data?.data.length === 0 && <p className="text-sm text-muted-foreground">No video jobs yet.</p>}
          <ul className="max-h-80 divide-y overflow-auto">
            {history.data?.data.map((item) => (
              <li key={item.id}>
                <button type="button" aria-pressed={jobId === item.id}
                  className="block w-full rounded-sm p-2 text-left text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-pressed:bg-muted"
                  onClick={() => openJob(item.id)}>
                  <span className="block font-medium">{item.title}</span>
                  <span className="block text-muted-foreground">{item.status === "completed" && item.archiveStatus ? archiveLabel[item.archiveStatus] : statusLabel[item.status]} · {dateTime.format(new Date(item.createdAt))} IST</span>
                </button>
                {item.telegramPublication && <p className="px-2 pb-2 text-xs text-muted-foreground">
                  {item.telegramPublication.url
                    ? <a className="underline" href={item.telegramPublication.url} target="_blank" rel="noreferrer">View Telegram post</a>
                    : telegramStatusLabel[item.telegramPublication.status]}
                </p>}
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            {before && <Button size="sm" variant="outline" onClick={() => setBefore(undefined)}>Latest jobs</Button>}
            {history.data?.nextCursor && <Button size="sm" variant="outline" onClick={() => setBefore(history.data?.nextCursor ?? undefined)}>Older jobs</Button>}
          </div>
          {jobId && details.isPending && <p role="status" className="text-sm text-muted-foreground">Loading job…</p>}
          {details.isError && <p role="alert" className="text-sm text-destructive">{details.error.message}</p>}
          {job && <div className="space-y-3 border-t pt-4">
            <h3 className="font-medium">{job.title}</h3>
            <p className="text-sm" role="status">
              {job.status === "running" ? stageLabel[job.stage] : statusLabel[job.status]}
              {job.attemptCount > 0 ? " · Attempt " + job.attemptCount : ""}
            </p>
            {job.voice && <p className="text-sm text-muted-foreground">
              Narration voice · {voices.find((voice) => voice.id === job.voice)?.label ?? job.voice}
            </p>}
            {job.lastError && <p className="text-sm text-destructive">{job.lastError}</p>}
            {job.status === "failed" && history.data?.enabled && <div className="space-y-2">
              <CustomVideoImage key={job.id} file={retryImage?.jobId === job.id ? retryImage.file : undefined}
                onChange={(file) => setRetryImage({ jobId: job.id, file })} />
              <Button size="sm" disabled={write.isPending} onClick={() => write.mutate({
                path: "/jobs/" + job.id + "/retry", values: { attempt: job.attemptCount },
                image: retryImage?.jobId === job.id ? retryImage.file : undefined,
              })}>{retryImage?.jobId === job.id && retryImage.file ? "Retry with custom image" : "Retry generation"}</Button>
            </div>}
            {job.artifact && job.archiveStatus && <div className="space-y-2 rounded-lg border p-3">
              <p className="text-sm font-medium" role="status">{archiveLabel[job.archiveStatus]}</p>
              {job.archiveStatus === "pending" && history.data?.archiveEnabled === false &&
                <p className="text-sm text-muted-foreground">Nextcloud storage is disabled.</p>}
              {job.archiveError && <p role="alert" className="text-sm text-destructive">{job.archiveError}</p>}
              {job.archiveStatus === "failed" && history.data?.archiveEnabled && <Button size="sm" disabled={write.isPending} onClick={() =>
                write.mutate({ path: "/jobs/" + job.id + "/archive/retry", values: { attempt: job.archiveAttemptCount } })}>Retry Nextcloud archive</Button>}
              {job.archiveStatus === "verified" && job.archiveAssets?.video && <>
                <video key={previewVersion} aria-label="Saved video preview" controls playsInline preload="none"
                  onPlaying={() => setReviewedVersion(previewVersion)} onError={() => setReviewedVersion(undefined)}
                  className="max-h-[65vh] w-full rounded-md bg-black"
                  src={"/api/" + base + "/jobs/" + encodeURIComponent(job.id) + "/preview"} />
                {job.archiveVerifiedAt && <p className="text-xs text-muted-foreground">
                  Verified {dateTime.format(new Date(job.archiveVerifiedAt))} IST
                </p>}
                <p className="text-xs text-muted-foreground">
                  {(job.archiveAssets.video.bytes / 1024 / 1024).toFixed(2)} MiB · {job.artifact.duration.toFixed(1)} seconds
                </p>
                {job.eligibility && <details open className="rounded-md border p-2 text-sm">
                  <summary className="cursor-pointer font-medium">Destination media eligibility</summary>
                  <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                    {Object.entries(job.eligibility).map(([destination, media]) => (
                      <li key={destination} className="text-xs">
                        <span className="font-medium">{destinationLabels[destination] ?? destination}</span>
                        {" · "}{media.eligible ? "Fits" : media.reason}
                        {" · "}{media.maxBytes === 50_000_000 ? "50 MB" : media.maxBytes / 1024 / 1024 + " MiB"}
                        {media.minSeconds ? ` · ${media.minSeconds}–${media.maxSeconds} s` : ` · up to ${media.maxSeconds} s`}
                      </li>
                    ))}
                  </ul>
                </details>}
                <p className="break-all text-xs text-muted-foreground">{job.archiveAssets.video.path}</p>
                {job.telegramTest && (job.telegramTest.enabled || job.telegramTest.approval) && job.archiveAssets.video.sha256 &&
                  <VideoTelegramTest key={job.id + job.archiveAssets.video.sha256} jobId={job.id} title={job.title}
                    sha256={job.archiveAssets.video.sha256} test={job.telegramTest}
                    onChange={() => cache.invalidateQueries({ queryKey: [...jobsKey, "detail", job.id] })} />}
              </>}
            </div>}
            {job.reelcast && (
              <PublishOnReelCast key={job.id + ":" + (job.archiveAssets?.manifest?.sha256 ?? "")} site={job.reelcast}
                jobId={job.id} duration={job.artifact?.duration ?? 0}
                manifestSha256={job.archiveStatus === "verified" && job.eligibility?.reelcast?.eligible !== false
                  ? job.archiveAssets?.manifest?.sha256 : undefined}
                onChange={() => cache.invalidateQueries({ queryKey: jobsKey })} />
            )}
            {job.socialMetadata && <section aria-label="Social metadata" className="space-y-2 rounded-lg border p-3 text-sm">
              <h4 className="font-semibold">Social metadata</h4>
              {job.socialMetadata.status === "ready" && job.socialMetadata.sourceBasis &&
                <p className="text-muted-foreground">Drafts ready · {job.socialMetadata.provider === "gemini" ? "Gemini" : "Claude"} · {metadataSourceLabel[job.socialMetadata.sourceBasis]}
                  {job.socialMetadata.sourceTruncated ? " (excerpt)" : ""}
                  {job.socialMetadata.model ? " · " + job.socialMetadata.model : ""}</p>}
              {job.socialMetadata.status !== "ready" && !job.socialMetadata.enabled &&
                <p className="text-muted-foreground">Social draft generation is unavailable.</p>}
              {job.socialMetadata.enabled && (job.socialMetadata.status === "queued" || job.socialMetadata.status === "running") &&
                <p role="status">Preparing social drafts…</p>}
              {job.socialMetadata.lastError && <p role="alert" className="text-destructive">{job.socialMetadata.lastError}</p>}
              {generateMetadata.isError && generateMetadata.variables === job.id &&
                <p role="alert" className="text-destructive">{generateMetadata.error.message}</p>}
              {job.socialMetadata.enabled && (job.socialMetadata.status === "missing" || job.socialMetadata.status === "failed") &&
                <Button size="sm" variant="outline" disabled={generateMetadata.isPending} onClick={() => generateMetadata.mutate(job.id)}>
                  {job.socialMetadata.status === "failed" ? "Retry social drafts" : "Generate social drafts"}
                </Button>}
            </section>}
            {(previewVersion || job.socialMetadata?.status === "ready") && !job.shortArticleUrl && <p role="status" className="text-sm text-muted-foreground">
              The ReelCast short link is unavailable. Social approval requires the short link.
            </p>}
            {!previewVersion && drafts && <section aria-label="Social caption previews" className="space-y-3 rounded-lg border p-3 text-sm">
              <h4 className="font-semibold">Social caption previews</h4>
              <p className="text-muted-foreground">Publishing requires a verified video preview.</p>
              {(["telegram", "instagram", "facebook"] as const).map((destination) => {
                const text = destination === "telegram"
                  ? [drafts.telegram.caption, job.shortArticleUrl, drafts.telegram.hashtags.join(" ")].filter(Boolean).join("\n\n")
                  : [drafts[destination].text, job.shortArticleUrl].filter(Boolean).join("\n\n");
                return <div key={destination}>
                  <h5 className="font-medium">{destinationLabels[destination]}</h5>
                  <p className="whitespace-pre-wrap break-words">{text}</p>
                </div>;
              })}
            </section>}
            {previewVersion && job.socialMetadata?.drafts?.telegram &&
              (job.telegram?.publication || !job.telegram?.enabled || !job.telegramChannel) && (
              <section aria-label="Telegram draft preview" className="space-y-2 rounded-lg border p-3 text-sm">
                <h4 className="font-semibold">Telegram draft preview</h4>
                <p className="whitespace-pre-wrap break-words">{job.socialMetadata.drafts.telegram.caption}</p>
                {job.shortArticleUrl && <a href={job.shortArticleUrl} className="block break-all underline"
                  target="_blank" rel="noreferrer">{job.shortArticleUrl}</a>}
                {job.socialMetadata.drafts.telegram.hashtags.length > 0 &&
                  <p className="break-words">{job.socialMetadata.drafts.telegram.hashtags.join(" ")}</p>}
              </section>
            )}
            {job.telegram && (job.telegram.publication || (job.telegramChannel && previewVersion)) &&
              <VideoTelegramPublishing key={(previewVersion ?? job.id) + ":" + job.shortArticleUrl} jobId={job.id} title={job.title}
                sha256={job.archiveStatus === "verified" ? previewSha : undefined}
                channel={job.telegramChannel} telegram={job.telegram} played={Boolean(previewVersion && reviewedVersion === previewVersion)}
                draft={job.socialMetadata?.drafts?.telegram ?? job.telegramTest?.approval} onChange={() => cache.invalidateQueries({ queryKey: jobsKey })} />}
            {previewVersion && previewSha && job.metaReels?.map((reel) =>
              <ReelCastMetaReels key={previewVersion + reel.destination + reel.accountId + ":" + job.shortArticleUrl} jobId={job.id} title={job.title}
                sha256={previewSha} articleUrl={job.shortArticleUrl} reel={reel}
                draft={job.socialMetadata?.drafts?.[reel.destination]?.text}
                captionLimit={job.reelCaptionLimit ?? 2200} played={reviewedVersion === previewVersion}
                onChange={() => cache.invalidateQueries({ queryKey: jobsKey })} />)}
            {previewVersion && previewSha && job.youtubeTest &&
              <YoutubeShortsTest key={previewVersion + ":" + job.youtubeTest.channelId + ":" + job.youtubeTest.manifestSha256 + ":" + job.shortArticleUrl}
                jobId={job.id} youtube={job.youtubeTest} articleUrl={job.shortArticleUrl} sha256={previewSha}
                played={reviewedVersion === previewVersion} onChange={() => cache.invalidateQueries({ queryKey: jobsKey })} />}
            {previewVersion && previewSha && job.socialUploads?.map((upload) =>
              <SocialUploadReview key={previewVersion + ":" + upload.destination + ":" + upload.target + ":" + job.shortArticleUrl} jobId={job.id}
                archiveSha256={previewSha} articleUrl={job.shortArticleUrl} played={reviewedVersion === previewVersion}
                upload={upload} onChange={() => cache.invalidateQueries({ queryKey: jobsKey })} />)}
            {job.artifact && <dl className="space-y-2 text-sm">
              <div><dt className="font-medium">Local worker file</dt><dd className="break-all text-muted-foreground">{job.artifact.path}</dd></div>
              <div><dt className="font-medium">Video</dt><dd>{job.artifact.duration.toFixed(1)} seconds · {job.artifact.timedWords} timed words</dd></div>
            </dl>}
            {job.script && <details>
              <summary className="cursor-pointer text-sm font-medium">English narration script</summary>
              {job.claudeModel && <p className="my-2 text-xs text-muted-foreground">{job.claudeModel} · {job.promptVersion}</p>}
              {job.script.sourceBasis && <p className="text-xs text-muted-foreground">{sourceLabel[job.script.sourceBasis]}</p>}
              {job.script.segments.map((segment, index) => <p key={index} className="mt-2 text-sm">{segment.text}</p>)}
            </details>}
          </div>}
        </section>
      </div>
    </main>
  );
}
