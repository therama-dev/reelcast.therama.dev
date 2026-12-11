import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAdminSession } from "./AdminSession";
import { api } from "./queries";

const labels = { threads: "Threads", discord: "Discord", slack: "Slack", mastodon: "Mastodon" } as const;
const details = { threads: "Topic tag (optional)", discord: "Attachment title", slack: "File title", mastodon: "Video description for accessibility" };
const statusLabels = { queued: "Queued", preparing: "Preparing verified video", processing: "Processing video", sending: "Sending",
  sent: "Published", failed: "Failed", unconfirmed: "Publication unconfirmed" } as const;
type Publication = {
  message: string; detail: string; status: keyof typeof statusLabels; postUrl: string | null; postId: string | null;
  target: string; lastError: string | null;
};
export type SocialUpload = {
  destination: keyof typeof labels; target: string | null; accountLabel: string | null; connected: boolean; enabled: boolean;
  eligible: boolean; limits: { message: number; detail: number; bytes: number }; draft: Pick<Publication, "message" | "detail">;
  publication: Publication | null;
};

export function socialUploadsActive(uploads?: SocialUpload[] | null) {
  return uploads?.some(({ publication }) =>
    publication && ["queued", "preparing", "processing", "sending"].includes(publication.status));
}

export function SocialUploadReview({ jobId, archiveSha256, articleUrl, played, upload, onChange }: {
  jobId: string; archiveSha256: string; articleUrl?: string | null; played: boolean; upload: SocialUpload;
  onChange: () => Promise<unknown>;
}) {
  const { csrf } = useAdminSession();
  const [message, setMessage] = useState<string>();
  const [detail, setDetail] = useState<string>();
  const [reviewed, setReviewed] = useState<string>();
  const platform = labels[upload.destination];
  const text = message ?? upload.draft.message;
  const attachment = detail ?? upload.draft.detail;
  const copy = { message: text.trim(), detail: attachment.trim() };
  const preview = articleUrl && copy.message.split(/\s+/).includes(articleUrl) ? copy.message : [copy.message, articleUrl].filter(Boolean).join("\n\n");
  const copyKey = JSON.stringify({ ...copy, preview });
  const length = upload.destination === "threads" ? new TextEncoder().encode(preview).length : preview.length;
  const valid = !!copy.message && length <= upload.limits.message && copy.detail.length <= upload.limits.detail &&
    (upload.destination === "threads" ? !copy.detail || /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'-]{0,49}$/u.test(copy.detail) : !!copy.detail);
  const ready = upload.enabled && Boolean(upload.target && articleUrl);
  const send = useMutation({
    mutationFn: (approvedCopy: typeof copy) => api<{ data: Publication }>(
      "v2/editorial/videos/jobs/" + encodeURIComponent(jobId) + "/social-uploads/approve", {
        method: "POST", headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ destination: upload.destination, target: upload.target, archiveSha256, articleUrl, ...approvedCopy }),
      }),
    onSuccess: onChange,
  });
  const publication = upload.publication ?? send.data?.data;

  return <section aria-label={platform + " video"} className="space-y-3 rounded-lg border p-3 text-sm">
    <h4 className="font-semibold">{platform}</h4>
    {(publication?.target || upload.accountLabel) &&
      <p className="break-all text-muted-foreground">{publication?.target ?? upload.accountLabel}</p>}
    {send.isError && <p role="alert" className="text-destructive">{send.error.message}</p>}
    {publication ? <>
      <p role="status">{statusLabels[publication.status]}</p>
      {publication.detail && <p className="break-words">{publication.detail}</p>}
      <p className="whitespace-pre-wrap break-words">{publication.message}</p>
      {publication.postUrl && <a className="underline" href={publication.postUrl} target="_blank" rel="noreferrer">View {platform} post</a>}
      {publication.postId && !publication.postUrl && <p className="text-muted-foreground">Receipt {publication.postId}</p>}
      {publication.lastError && <p role="status" className="text-muted-foreground">{publication.lastError}</p>}
    </> : <>
      {!upload.connected && <p className="text-muted-foreground">{upload.destination === "slack"
        ? "Connect a Slack bot with file upload access and select a channel."
        : "Connect this destination to enable publishing."}</p>}
      {upload.connected && !upload.eligible && <p className="text-muted-foreground">
        This destination needs an MP4 within {upload.limits.bytes / 1024 / 1024} MiB.
      </p>}
      {upload.connected && upload.eligible && !ready && <p className="text-muted-foreground">{articleUrl ? "Publishing is paused for this destination." : "A ReelCast short link is required for publishing."}</p>}
      {ready && !played && <p className="text-muted-foreground">Play the saved video to enable approval.</p>}
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        if (ready && played && valid && reviewed === copyKey && !send.isPending) send.mutate(copy);
      }}>
        <label className="grid gap-1">Post message
          <Textarea rows={3} maxLength={upload.limits.message} value={text}
            onChange={(event) => { setMessage(event.target.value); setReviewed(undefined); }} />
        </label>
        <label className="grid gap-1">{details[upload.destination]}
          <Input maxLength={upload.limits.detail} value={attachment}
            onChange={(event) => { setDetail(event.target.value); setReviewed(undefined); }} />
        </label>
        <div className="rounded-md border bg-muted/30 p-2">
          <p className="mb-1 font-medium">Post preview</p>
          <p className="whitespace-pre-wrap break-words">{preview}</p>
        </div>
        <p className="text-xs text-muted-foreground">{length} / {upload.limits.message} {upload.destination === "threads" ? "bytes" : "characters"}</p>
        <label className="flex items-start gap-2">
          <input type="checkbox" disabled={!ready || !played || !valid} checked={reviewed === copyKey}
            onChange={(event) => setReviewed(event.target.checked ? copyKey : undefined)} />
          I reviewed the saved video, destination and post copy.
        </label>
        <Button type="submit" disabled={!ready || !played || !valid || reviewed !== copyKey || send.isPending}>
          Approve &amp; publish to {platform}
        </Button>
      </form>
    </>}
  </section>;
}
