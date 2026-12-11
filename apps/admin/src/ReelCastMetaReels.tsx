import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAdminSession } from "./AdminSession";
import { api } from "./queries";

const label = { instagram: "Instagram Reels", facebook: "Facebook Reels" } as const;
const statusLabel = {
  queued: "Queued", uploading: "Uploading the saved video", processing: "Processing at Meta",
  publishing: "Checking publication", sent: "Published", failed: "Failed", unconfirmed: "Publication unconfirmed",
};

type ReelPublication = {
  accountId: string; caption: string; status: keyof typeof statusLabel;
  containerId: string | null; postId: string | null; postUrl: string | null; lastError: string | null;
};
export type ReelReview = {
  destination: keyof typeof label; accountId: string | null; enabled: boolean; eligible?: boolean; publication: ReelPublication | null;
};

export function metaReelsActive(reels?: ReelReview[] | null) {
  return reels?.some(({ publication }) => publication &&
    ["queued", "uploading", "processing", "publishing"].includes(publication.status));
}

export function ReelCastMetaReels({ jobId, title, sha256, articleUrl, played, reel, draft, captionLimit, onChange }: {
  jobId: string; title: string; sha256: string; articleUrl?: string | null; played: boolean; reel: ReelReview;
  draft?: string; captionLimit: number; onChange: () => Promise<unknown>;
}) {
  const { csrf } = useAdminSession();
  const [editedText, setEditedText] = useState<string>();
  const [approvedCopy, setApprovedCopy] = useState<string>();
  const text = editedText ?? draft ?? (title.slice(0, 500) + "\n\n#ReelCast #MovieNews");
  const caption = text.trim();
  const link = articleUrl && !caption.split(/\s+/).includes(articleUrl) ? articleUrl : "";
  const preview = [caption, link].filter(Boolean).join("\n\n");
  const approved = approvedCopy === preview;
  const accountId = reel.publication?.accountId ?? reel.accountId;
  const ready = Boolean(reel.enabled && reel.eligible !== false && accountId && articleUrl);
  const validCopy = caption.length > 0 && preview.length <= captionLimit;
  const send = useMutation({
    mutationFn: (reviewedText: string) => api<{ data: ReelPublication }>(
      "v2/editorial/videos/jobs/" + encodeURIComponent(jobId) + "/meta-reels/approve", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ destination: reel.destination, accountId, archiveSha256: sha256, articleUrl, text: reviewedText }),
      },
    ),
    onSuccess: onChange,
  });
  const publication = reel.publication ?? send.data?.data;
  const platform = label[reel.destination];

  return (
    <section aria-label={platform} className="space-y-3 rounded-lg border p-3 text-sm">
      <h4 className="font-semibold">{platform}</h4>
      {accountId && <p className="text-muted-foreground">Account {accountId}</p>}
      {send.isError && <p role="alert" className="text-destructive">{send.error.message}</p>}
      {publication ? <>
        <p role="status" className="font-medium">{statusLabel[publication.status]}</p>
        <p className="whitespace-pre-wrap break-all">{publication.caption}</p>
        {publication.postUrl && <a className="inline-block underline" href={publication.postUrl}
          target="_blank" rel="noreferrer">View {platform} post</a>}
        {publication.postId && <p className="text-xs text-muted-foreground">Post ID {publication.postId}</p>}
        {publication.containerId && !publication.postId &&
          <p className="text-xs text-muted-foreground">Upload ID {publication.containerId}</p>}
        {publication.lastError && <p role="status" className="text-muted-foreground">{publication.lastError}</p>}
      </> : <>
        {!ready && <p className="text-muted-foreground">{reel.eligible === false ? "This video is outside the media limits for this destination."
          : reel.enabled ? "A ReelCast short link is required for publishing." : "Publishing is paused for this destination."}</p>}
        {ready && !played && <p className="text-muted-foreground">Play the saved video to enable approval.</p>}
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          if (ready && played && approved && validCopy && !send.isPending) send.mutate(caption);
        }}>
          <label className="grid gap-1">
            {reel.destination === "instagram" ? "Caption and hashtags" : "Description and hashtags"}
            <Textarea rows={3} value={text} maxLength={captionLimit} onChange={(event) => {
              setEditedText(event.currentTarget.value);
              setApprovedCopy(undefined);
            }} />
          </label>
          <div className="rounded-md border bg-muted/30 p-2">
            <p className="mb-1 font-medium">Post preview</p>
            <p className="whitespace-pre-wrap break-all">{preview}</p>
          </div>
          <p className="text-xs text-muted-foreground">
            {preview.length} / {captionLimit} characters including the article link.
            {reel.destination === "instagram" && " Instagram may display the link as plain text."}
          </p>
          <label className="flex items-start gap-2">
            <input type="checkbox" className="mt-0.5 size-4 accent-primary" disabled={!played || !ready}
              checked={approved} onChange={(event) => setApprovedCopy(event.currentTarget.checked ? preview : undefined)} />
            I reviewed the saved video and copy and approve posting to this account.
          </label>
          <Button type="submit" disabled={!approved || !played || !ready || !validCopy || send.isPending}>
            Approve &amp; publish to {platform}
          </Button>
        </form>
      </>}
    </section>
  );
}
