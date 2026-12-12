import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useAdminSession } from "./AdminSession";
import { api } from "./queries";

type Platform = "telegram" | "instagram" | "facebook" | "youtube" | "threads" | "discord" | "slack" | "mastodon";
const platforms: { id: Platform; label: string }[] = [
  { id: "telegram", label: "Telegram" }, { id: "instagram", label: "Instagram" },
  { id: "facebook", label: "Facebook" }, { id: "youtube", label: "YouTube" },
  { id: "threads", label: "Threads" }, { id: "discord", label: "Discord" },
  { id: "slack", label: "Slack" }, { id: "mastodon", label: "Mastodon" },
];
type Job = { id: string; title: string; status: string; archiveStatus: string; createdAt: string; artifact: { duration: number; bytes: number } | null };
type Article = { articleId: string; title: string; publisher: string; articleUrl: string; imageUrl: string | null; summary: string | null };
type Detail = Job & { articleUrl?: string | null; shortArticleUrl?: string | null; archiveAssets?: { video?: { sha256: string } } | null;
  socialMetadata?: { drafts?: { telegram?: { caption: string; hashtags: string[] }; instagram?: { text: string }; facebook?: { text: string } } | null } | null;
  telegram?: { publication?: Publication | null; enabled: boolean; articleUrl?: string | null };
  telegramChannel?: { channel: string; title: string } | null;
  metaReels?: { destination: "instagram" | "facebook"; publication?: Publication | null; enabled: boolean; eligible?: boolean; accountId?: string | null }[] | null;
  youtubeTest?: { publication?: Publication | null; enabled: boolean; connected: boolean; channelId: string | null; manifestSha256: string | null; draft: { title: string; description: string; tags: string[]; categoryId: "1" | "24" } } | null;
  socialUploads?: { destination: "threads" | "discord" | "slack" | "mastodon"; publication?: Publication | null; enabled: boolean; eligible: boolean; target: string | null; draft: { message: string; detail: string } }[] | null;
};
type Publication = { status?: string; postUrl?: string | null; url?: string | null; lastError?: string | null; attemptCount?: number };
type Toast = { kind: "success" | "error"; text: string };

const statusText = (publication?: Publication | null, unavailable = false) => {
  if (!publication) return unavailable ? "Unavailable" : "Not approved";
  if (publication.status === "sent" || publication.status === "ready") return "Published";
  if (publication.status === "failed") return "Failed";
  return (publication.status ?? "Pending").replaceAll("_", " ");
};

function platformPublication(detail: Detail, platform: Platform) {
  if (platform === "telegram") return detail.telegram?.publication;
  if (platform === "instagram" || platform === "facebook") return detail.metaReels?.find((item) => item.destination === platform)?.publication;
  if (platform === "youtube") return detail.youtubeTest?.publication;
  return detail.socialUploads?.find((item) => item.destination === platform)?.publication;
}

function platformPreview(detail: Detail, platform: Platform) {
  const url = detail.shortArticleUrl ?? detail.articleUrl ?? "";
  if (platform === "telegram") {
    const draft = detail.socialMetadata?.drafts?.telegram;
    return [draft?.caption ?? detail.title, url, draft?.hashtags.join(" ")].filter(Boolean).join("\n\n");
  }
  if (platform === "instagram" || platform === "facebook") {
    const draft = detail.socialMetadata?.drafts?.[platform];
    return [draft?.text ?? detail.title, url].filter(Boolean).join("\n\n");
  }
  if (platform === "youtube") return [detail.youtubeTest?.draft.title ?? detail.title, detail.youtubeTest?.draft.description, url].filter(Boolean).join("\n\n");
  const draft = detail.socialUploads?.find((item) => item.destination === platform)?.draft;
  return [draft?.message ?? detail.title, url, draft?.detail].filter(Boolean).join("\n\n");
}

export function EditorialStudio() {
  const { csrf } = useAdminSession();
  const cache = useQueryClient();
  const [selectedId, setSelectedId] = useState<string>();
  const [selectedPlatforms, setSelectedPlatforms] = useState<Platform[]>([]);
  const [toast, setToast] = useState<Toast>();
  const [publishing, setPublishing] = useState(false);
  const [progress, setProgress] = useState<Record<string, string>>({});
  const [articleQuery, setArticleQuery] = useState("");
  const [article, setArticle] = useState<Article>();
  const [voice, setVoice] = useState<string>();
  const [customImage, setCustomImage] = useState<File>();
  const [generationMessage, setGenerationMessage] = useState<string>();
  const [generationError, setGenerationError] = useState<string>();
  const articles = useQuery({
    queryKey: ["admin", "editorial-studio", "articles", articleQuery],
    queryFn: () => api<{ data: Article[] }>("v2/editorial/videos/articles?" + new URLSearchParams({ q: articleQuery })),
    enabled: articleQuery.trim().length > 0,
  });
  const [played, setPlayed] = useState(false);
  const jobs = useQuery({
    queryKey: ["admin", "editorial-studio", "jobs"],
    queryFn: () => api<{ data: Job[]; voices?: { id: string; label: string }[]; defaultVoice?: string; enabled?: boolean }>("v2/editorial/videos/jobs"),
    refetchInterval: 5000,
  });
  const jobDetails = useQuery({
    queryKey: ["admin", "editorial-studio", "all-details", jobs.data?.data.map((job) => job.id).join(",")],
    queryFn: async () => {
      const entries = await Promise.all((jobs.data?.data ?? []).map(async (job) => [job.id, (await api<{ data: Detail }>("v2/editorial/videos/jobs/" + job.id)).data] as const));
      return new Map(entries);
    },
    enabled: Boolean(jobs.data?.data.length), refetchInterval: 5000,
  });
  const detail = useQuery({
    queryKey: ["admin", "editorial-studio", "detail", selectedId],
    queryFn: () => api<{ data: Detail }>("v2/editorial/videos/jobs/" + selectedId),
    enabled: Boolean(selectedId), refetchInterval: 3000,
  });
  const selected = detail.data?.data;
  const rows = jobs.data?.data ?? [];
  const allDetails = jobDetails.data;
  const publishedCount = useMemo(() => rows.filter((row) => row.status === "completed" && row.archiveStatus === "verified").length, [rows]);

  async function imageBase64(file: File) {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("The custom image could not be read."));
      reader.onload = () => resolve(String(reader.result).split(",", 2)[1]);
      reader.readAsDataURL(file);
    });
  }

  async function generateVideo() {
    if (!article || (!article.imageUrl && !customImage)) return;
    setGenerationMessage("Queueing video generation…"); setGenerationError(undefined);
    try {
      const customImageData = customImage ? await imageBase64(customImage) : undefined;
      const response = await api<{ data: Job }>("v2/editorial/videos/articles/" + article.articleId + "/generate", {
        method: "POST", headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ requestId: crypto.randomUUID(), voice: voice ?? jobs.data?.defaultVoice, ...(customImageData ? { customImage: customImageData } : {}) }),
      });
      setSelectedId(response.data.id); setGenerationMessage("Video queued. Studio will update as it renders and archives to Nextcloud.");
      await cache.invalidateQueries({ queryKey: ["admin", "editorial-studio"] });
    } catch (error) { setGenerationMessage(undefined); setGenerationError(error instanceof Error ? error.message : "Video generation failed."); }
  }

  function togglePlatform(platform: Platform) {
    setSelectedPlatforms((current) => current.includes(platform) ? current.filter((item) => item !== platform) : [...current, platform]);
  }

  async function publish() {
    if (!selected || !played || !selected.archiveAssets?.video?.sha256 || !selected.shortArticleUrl || !selectedPlatforms.length) return;
    setPublishing(true); setToast(undefined); setProgress(Object.fromEntries(selectedPlatforms.map((platform) => [platform, "Waiting"])));
    const results: string[] = [];
    for (const platform of selectedPlatforms) {
      setProgress((current) => ({ ...current, [platform]: "Validating" }));
      try {
        const publication = platformPublication(selected, platform);
        if (publication && publication.status !== "failed") { results.push(platform + " already queued"); continue; }
        let path = ""; let body: Record<string, unknown> = {};
        const sha256 = selected.archiveAssets.video.sha256;
        if (platform === "telegram") {
          const channel = selected.telegramChannel?.channel;
          if (!channel) throw new Error("Telegram channel is unavailable");
          path = "telegram/approve"; body = { channel, archiveSha256: sha256, articleUrl: selected.shortArticleUrl, caption: selected.title, hashtags: [] };
        } else if (platform === "instagram" || platform === "facebook") {
          const reel = selected.metaReels?.find((item) => item.destination === platform);
          if (!reel?.accountId) throw new Error(platform + " account is unavailable");
          path = "meta-reels/approve"; body = { destination: platform, accountId: reel.accountId, archiveSha256: sha256, articleUrl: selected.shortArticleUrl, text: selected.title };
        } else if (platform === "youtube") {
          const youtube = selected.youtubeTest;
          if (!youtube?.channelId || !youtube.manifestSha256) throw new Error("YouTube is unavailable");
          path = "youtube-test/approve"; body = { channelId: youtube.channelId, archiveSha256: sha256, manifestSha256: youtube.manifestSha256, articleUrl: selected.shortArticleUrl, copy: { ...youtube.draft, madeForKids: false } };
        } else {
          const upload = selected.socialUploads?.find((item) => item.destination === platform);
          if (!upload?.target) throw new Error(platform + " account is unavailable");
          path = "social-uploads/approve"; body = { destination: platform, target: upload.target, archiveSha256: sha256, articleUrl: selected.shortArticleUrl, message: upload.draft.message, detail: upload.draft.detail };
        }
        setProgress((current) => ({ ...current, [platform]: "Queueing" }));
        await api("v2/editorial/videos/jobs/" + selected.id + "/" + path, { method: "POST", headers: { "content-type": "application/json", "x-csrf-token": csrf }, body: JSON.stringify(body) });
        setProgress((current) => ({ ...current, [platform]: "Queued" }));
        results.push(platform + " queued");
      } catch (error) { setProgress((current) => ({ ...current, [platform]: "Failed" })); results.push(platform + " failed: " + (error instanceof Error ? error.message : "request failed")); }
    }
    setPublishing(false); setToast({ kind: results.some((item) => item.includes("failed")) ? "error" : "success", text: results.join(" · ") });
  }

  async function retry(platform: Platform) {
    if (!selected) return;
    try {
      await api("v2/editorial/videos/jobs/" + selected.id + "/delivery/retry", {
        method: "POST", headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ destination: platform }),
      });
      setToast({ kind: "success", text: platform + " has been queued for retry." });
      await cache.invalidateQueries({ queryKey: ["admin", "editorial-studio"] });
    } catch (error) { setToast({ kind: "error", text: error instanceof Error ? error.message : "Retry failed" }); }
  }

  return <main className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6">
    <header><h1 className="font-display text-3xl font-semibold sm:text-4xl">Video Studio</h1>
      <p className="mt-1 text-sm text-muted-foreground">Review one saved video across every social destination, then approve the selected platforms together.</p></header>
    {toast && <div role="status" className={"rounded-lg border p-3 text-sm " + (toast.kind === "error" ? "border-destructive text-destructive" : "border-green-600 text-green-700")}>{toast.text}</div>}
    <section aria-labelledby="create-video" className="space-y-4 rounded-xl border bg-card p-4">
      <div><h2 id="create-video" className="text-lg font-semibold">Create a video</h2><p className="text-sm text-muted-foreground">Search an article, choose the narration voice, add a custom image when needed, and generate without leaving Studio.</p></div>
      <form className="flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); setArticleQuery(new FormData(event.currentTarget).get("article")?.toString().trim() ?? ""); }}>
        <input aria-label="Search articles" name="article" className="min-w-64 flex-1 rounded-md border bg-background px-3 py-2 text-sm" placeholder="Search by article title, ID, or URL" />
        <Button type="submit" variant="secondary">Search articles</Button>
      </form>
      {articles.isPending && <p role="status" className="text-sm text-muted-foreground">Searching articles…</p>}
      {articles.data?.data.length ? <div className="grid gap-2 sm:grid-cols-2">{articles.data.data.map((item) => <button type="button" key={item.articleId} className={"rounded-md border p-3 text-left text-sm " + (article?.articleId === item.articleId ? "bg-muted" : "")} onClick={() => { setArticle(item); setCustomImage(undefined); }}><span className="block font-medium">{item.title}</span><span className="text-muted-foreground">{item.publisher}{item.imageUrl ? "" : " · Custom image required"}</span></button>)}</div> : null}
      {article && <div className="grid gap-4 border-t pt-4 lg:grid-cols-[1fr_auto]">
        <div><h3 className="font-medium">{article.title}</h3><p className="mt-1 text-sm text-muted-foreground">{article.summary ?? "No summary available"}</p><a className="mt-1 block break-all text-xs underline" href={article.articleUrl} target="_blank" rel="noreferrer">{article.articleUrl}</a></div>
        <div className="grid gap-2 sm:grid-cols-2 lg:min-w-[26rem]">
          <label className="grid gap-1 text-sm">Narration voice<select className="rounded-md border bg-background px-3 py-2" value={voice ?? jobs.data?.defaultVoice ?? ""} onChange={(event) => setVoice(event.target.value)}>{(jobs.data?.voices ?? []).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
          <label className="grid gap-1 text-sm">Custom image<input type="file" accept=".jpg,.jpeg,.png,.webp,.avif" onChange={(event) => { const file = event.target.files?.[0]; if (file && file.size <= 20_000_000) setCustomImage(file); else if (file) setGenerationError("Upload a JPEG, PNG, WebP or AVIF image up to 20 MB."); }} /></label>
          <Button className="sm:col-span-2" disabled={(!article.imageUrl && !customImage) || !jobs.data?.enabled} onClick={() => void generateVideo()}>Generate video in Studio</Button>
        </div>
      </div>}
      {generationMessage && <p role="status" className="text-sm text-muted-foreground">{generationMessage}</p>}
      {generationError && <p role="alert" className="text-sm text-destructive">{generationError}</p>}
    </section>
    <section aria-labelledby="published-video-history" className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="published-video-history" className="text-lg font-semibold">Published videos and delivery status</h2><span className="text-sm text-muted-foreground">{publishedCount} archived video{publishedCount === 1 ? "" : "s"}</span></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-left text-sm"><thead><tr className="border-b text-muted-foreground"><th className="p-2">Article / video</th><th className="p-2">Archive</th>{platforms.map((platform) => <th key={platform.id} className="p-2">{platform.label}</th>)}</tr></thead>
        <tbody>{rows.map((row) => { const isSelected = row.id === selectedId; const rowDetail = allDetails?.get(row.id); return <tr key={row.id} className={"border-b align-top " + (isSelected ? "bg-muted/50" : "")}><td className="p-2"><button type="button" className="text-left font-medium hover:underline" onClick={() => { setSelectedId(row.id); setPlayed(false); }}>{row.title}</button><span className="block text-xs text-muted-foreground">{new Date(row.createdAt).toLocaleString("en-IN")}{row.artifact ? " · " + row.artifact.duration.toFixed(1) + "s" : ""}</span></td><td className="p-2">{row.archiveStatus}</td>{platforms.map((platform) => { const publication = rowDetail ? platformPublication(rowDetail, platform) : undefined; return <td key={platform.id} className="p-2 capitalize"><span>{statusText(publication)}</span>{publication?.attemptCount ? <span className="block text-xs text-muted-foreground">Attempts: {publication.attemptCount}</span> : null}{publication?.lastError && <span className="block max-w-36 truncate text-xs text-destructive" title={publication.lastError}>{publication.lastError}</span>}{(publication?.postUrl ?? publication?.url) && <a className="block text-xs underline" href={publication.postUrl ?? publication.url ?? "#"} target="_blank" rel="noreferrer">Open post</a>}</td>; })}</tr>; })}</tbody></table></div>
      {jobs.isPending && <p role="status" className="text-sm text-muted-foreground">Loading video history…</p>}
      {jobs.isError && <p role="alert" className="text-sm text-destructive">{jobs.error.message}</p>}
    </section>
    {selected && <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,32rem)]">
      <div className="space-y-4 rounded-xl border bg-card p-4"><div><h2 className="text-xl font-semibold">{selected.title}</h2><p className="text-sm text-muted-foreground">{selected.shortArticleUrl ?? selected.articleUrl ?? "Article link unavailable"}</p></div>
        {selected.archiveStatus === "verified" ? <video className="max-h-[70vh] w-full rounded-lg bg-black" controls playsInline src={"/api/v2/editorial/videos/jobs/" + selected.id + "/preview"} onPlaying={() => setPlayed(true)} /> : <p className="rounded-lg border p-4 text-sm">The video must be verified in Nextcloud before it can be reviewed.</p>}
        <p className="text-xs text-muted-foreground">{played ? "Preview reviewed. Platform approval is enabled." : "Play the saved video to enable approval."}</p></div>
      <div className="space-y-4 rounded-xl border bg-card p-4"><h2 className="text-xl font-semibold">Review and publish</h2><div className="grid gap-2 sm:grid-cols-2">{platforms.map((platform) => { const publication = platformPublication(selected, platform); const failed = publication?.status === "failed"; return <label key={platform.id} className="flex items-center gap-2 rounded-md border p-2 text-sm"><input type="checkbox" checked={selectedPlatforms.includes(platform.id)} disabled={Boolean(publication && !failed)} onChange={() => togglePlatform(platform.id)} /><span className="min-w-0 flex-1"><span className="block font-medium">{platform.label}</span><span className="block capitalize text-muted-foreground">{statusText(publication)}</span>{publication?.lastError && <span className="block truncate text-xs text-destructive">{publication.lastError}</span>}</span></label>; })}</div>
        <div className="rounded-lg border bg-muted/30 p-3 text-sm"><p className="font-medium">Platform previews</p>{selectedPlatforms.length ? selectedPlatforms.map((platform) => <div key={platform} className="mt-2 rounded-md border bg-background p-2"><p className="font-medium">{platforms.find((item) => item.id === platform)?.label}</p><p className="whitespace-pre-wrap break-words text-muted-foreground">{platformPreview(selected, platform)}</p></div>) : <p className="mt-1 text-muted-foreground">Select platforms to preview their posts.</p>}</div>
        {platforms.some((platform) => platformPublication(selected, platform)?.status === "failed") && <div className="space-y-2 rounded-lg border border-destructive/40 p-3 text-sm"><p className="font-medium text-destructive">Failed destinations</p>{platforms.filter((platform) => platformPublication(selected, platform)?.status === "failed").map((platform) => <div key={platform.id} className="flex items-center justify-between gap-2"><span>{platform.label} · Attempts: {platformPublication(selected, platform)?.attemptCount ?? 0}</span><Button size="sm" variant="outline" onClick={() => void retry(platform.id)}>Retry</Button></div>)}</div>}
        <Button disabled={!played || !selectedPlatforms.length || publishing} onClick={() => void publish()}>{publishing ? "Publishing selected platforms…" : "Approve and publish selected"}</Button>
        {publishing && <p role="status" className="text-sm text-muted-foreground">Validating the archive, queueing each approved destination, and recording receipts…</p>}
        {Object.keys(progress).length > 0 && <ul aria-label="Publishing progress" className="space-y-1 text-sm">{Object.entries(progress).map(([platform, state]) => <li key={platform} className="flex justify-between rounded border px-2 py-1"><span>{platforms.find((item) => item.id === platform)?.label}</span><span className={state === "Failed" ? "text-destructive" : "text-muted-foreground"}>{state}{state === "Validating" || state === "Queueing" ? " …" : ""}</span></li>)}</ul>}
      </div></section>}
  </main>;
}
