import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAdminSession } from "./AdminSession";
import { api } from "./queries";

const labels = { queued: "Queued for YouTube", uploading: "Uploading to YouTube", processing: "Processing on YouTube",
  captions: "Checking captions and publication", ready: "Private upload ready", failed: "YouTube publication failed", unconfirmed: "YouTube publication unconfirmed" };
type Draft = { title: string; description: string; tags: string[]; categoryId: "1" | "24" };
type Publication = { status: keyof typeof labels; channelId: string; videoId: string | null; captionId: string | null;
  copy: Draft & { madeForKids: boolean }; lastError: string | null; publicAt?: string | null };
export type YoutubeTest = {
  channelId: string | null; enabled: boolean; connected: boolean; manifestSha256: string | null;
  draft: Draft; publication: Publication | null;
};

export function youtubeTestActive(test?: YoutubeTest | null) {
  return !!test?.publication && ["queued", "uploading", "processing", "captions"].includes(test.publication.status);
}

export function YoutubeShortsTest({ jobId, youtube, articleUrl, sha256, played, onChange }: {
  jobId: string; youtube: YoutubeTest; articleUrl?: string | null; sha256: string; played: boolean; onChange: () => Promise<unknown>;
}) {
  const { csrf } = useAdminSession();
  const [title, setTitle] = useState<string>();
  const [description, setDescription] = useState<string>();
  const [tagText, setTagText] = useState<string>();
  const [categoryId, setCategoryId] = useState<Draft["categoryId"]>();
  const [audience, setAudience] = useState("");
  const [reviewed, setReviewed] = useState<string>();
  const draftTitle = title ?? youtube.draft.title;
  const draftDescription = description ?? youtube.draft.description;
  const draftTags = tagText ?? youtube.draft.tags.join("\n");
  const tags = Array.from(new Set(draftTags.split("\n").map((tag) => tag.trim()).filter(Boolean)));
  const copy = { title: draftTitle.trim(), description: draftDescription.trim(), tags,
    categoryId: categoryId ?? youtube.draft.categoryId, madeForKids: audience === "children" };
  const link = articleUrl && !copy.description.split(/\s+/).includes(articleUrl) ? articleUrl : "";
  const preview = [copy.description, link].filter(Boolean).join("\n\n");
  const checkedCopy = JSON.stringify({ copy, preview, audience });
  const encoder = new TextEncoder();
  const tagsBytes = tags.reduce((size, tag, index) => size + encoder.encode(tag).length + (tag.includes(" ") ? 2 : 0) + (index ? 1 : 0), 0);
  const valid = Boolean(audience && copy.description && copy.title && copy.title.length <= 100 &&
    ![copy.title, copy.description, ...tags].some((part) => /[<>]/.test(part)) && tags.length <= 30 &&
    tags.every((tag) => tag.length <= 100) && tagsBytes <= 500 && encoder.encode(preview).length <= 5000);
  const ready = youtube.enabled && Boolean(youtube.channelId && youtube.manifestSha256 && articleUrl);
  const submit = useMutation({
    mutationFn: (reviewedCopy: typeof copy) => api<{ data: Publication }>(
      "v2/editorial/videos/jobs/" + encodeURIComponent(jobId) + "/youtube-test/approve",
      { method: "POST", headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ channelId: youtube.channelId, archiveSha256: sha256, manifestSha256: youtube.manifestSha256,
          articleUrl, copy: reviewedCopy }) },
    ),
    onSuccess: onChange,
  });
  const publication = youtube.publication ?? submit.data?.data;
  const channelId = publication?.channelId ?? youtube.channelId;
  const approved = reviewed === checkedCopy;

  return <section aria-label="YouTube Shorts publishing" className="space-y-3 rounded-lg border p-3 text-sm">
    <h4 className="font-semibold">YouTube Shorts publishing</h4>
    {channelId && <a className="block break-all underline" href={"https://www.youtube.com/channel/" + channelId}
      target="_blank" rel="noreferrer">YouTube channel {channelId}</a>}
    {submit.isError && <p role="alert" className="text-destructive">{submit.error.message}</p>}
    {publication ? <>
      <p role="status">{publication.publicAt ? "Published on YouTube" : labels[publication.status]}</p>
      <p className="font-medium">{publication.copy.title}</p>
      <p className="whitespace-pre-wrap break-words">{publication.copy.description}</p>
      {publication.videoId && <a className="underline"
        href={publication.publicAt ? "https://www.youtube.com/watch?v=" + publication.videoId
          : "https://studio.youtube.com/video/" + publication.videoId + "/edit"}
        target="_blank" rel="noreferrer">{publication.publicAt ? "View on YouTube" : "Open in YouTube Studio"}</a>}
      {publication.captionId && <p>English captions verified</p>}
      {publication.lastError && <p role="alert" className="text-destructive">{publication.lastError}</p>}
    </> : <>
      {!youtube.connected && <p className="text-muted-foreground">Google OAuth connection required before approving.</p>}
      {youtube.connected && !ready && <p className="text-muted-foreground">YouTube publishing is paused or the archived video and captions need verification.</p>}
      {ready && !played && <p className="text-muted-foreground">Play the saved video to enable approval.</p>}
      <p className="text-muted-foreground">Public after YouTube processes the video and English captions</p>
      {youtube.manifestSha256 && <a className="underline" target="_blank" rel="noreferrer"
        href={"/api/v2/editorial/videos/jobs/" + encodeURIComponent(jobId) + "/reelcast/preview/captions.vtt"}>Review the English caption track</a>}
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        if (ready && played && approved && valid && !submit.isPending) submit.mutate(copy);
      }}>
        <label className="grid gap-1">Title
          <Input value={draftTitle} maxLength={100} onChange={(event) => { setTitle(event.target.value); setReviewed(undefined); }} />
        </label>
        <label className="grid gap-1">Description and hashtags
          <Textarea rows={4} value={draftDescription} maxLength={5000}
            onChange={(event) => { setDescription(event.target.value); setReviewed(undefined); }} />
        </label>
        <label className="grid gap-1">Video tags, one per line
          <Textarea rows={2} value={draftTags} maxLength={530} onChange={(event) => { setTagText(event.target.value); setReviewed(undefined); }} />
        </label>
        <label className="grid gap-1">Category
          <select className="rounded-md border bg-background p-2" value={copy.categoryId}
            onChange={(event) => { setCategoryId(event.target.value === "1" ? "1" : "24"); setReviewed(undefined); }}>
            <option value="1">Film &amp; Animation</option>
            <option value="24">Entertainment</option>
          </select>
        </label>
        <label className="grid gap-1">Audience
          <select className="rounded-md border bg-background p-2" value={audience}
            onChange={(event) => { setAudience(event.target.value); setReviewed(undefined); }}>
            <option value="">Choose an audience</option>
            <option value="general">General audience</option>
            <option value="children">Made for kids</option>
          </select>
        </label>
        <div className="rounded-md border bg-muted/30 p-2">
          <p className="mb-1 font-medium">Description preview</p>
          <p className="whitespace-pre-wrap break-words">{preview}</p>
        </div>
        <label className="flex items-start gap-2">
          <input type="checkbox" disabled={!played || !ready || !valid} checked={approved}
            onChange={(event) => setReviewed(event.target.checked ? checkedCopy : undefined)} />
          I reviewed the saved video, caption track and copy, and approve publishing publicly to this channel.
        </label>
        <Button type="submit" disabled={!ready || !played || !valid || !approved || submit.isPending}>Approve & publish to YouTube</Button>
      </form>
    </>}
  </section>;
}
