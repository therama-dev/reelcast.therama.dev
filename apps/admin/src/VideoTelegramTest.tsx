import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAdminSession } from "./AdminSession";
import { api } from "./queries";

type TestApproval = {
  channel: string;
  caption: string;
  hashtags: string[];
  status: "queued" | "sending" | "simulated" | "failed";
  attempts: number;
  lastError: string | null;
  receipt: string | null;
};

export type TelegramVideoTest = { enabled: boolean; channel: string; approval: TestApproval | null };

const statusLabel: Record<TestApproval["status"], string> = {
  queued: "Simulation queued",
  sending: "Checking the saved video",
  simulated: "Telegram simulation succeeded",
  failed: "Telegram simulation failed",
};
const captionLimit = 1024;

export function VideoTelegramTest({ jobId, title, sha256, test, onChange }: {
  jobId: string;
  title: string;
  sha256: string;
  test: TelegramVideoTest;
  onChange: () => Promise<unknown>;
}) {
  const { csrf } = useAdminSession();
  const send = useMutation({
    mutationFn: ({ action, body }: { action: "approve" | "retry"; body: unknown }) =>
      api("v2/editorial/videos/jobs/" + encodeURIComponent(jobId) + "/telegram-test/" + action, {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify(body),
      }),
    onSuccess: onChange,
  });

  const approved = test.approval;
  return (
    <section aria-label="Telegram simulation" className="space-y-3 rounded-lg border p-3 text-sm">
      <h4 className="font-semibold">Telegram simulation</h4>
      <p className="text-muted-foreground">Test destination {approved?.channel ?? test.channel}. Deliveries are simulated.</p>
      {send.isError && <p role="alert" className="text-destructive">{send.error.message}</p>}
      {approved ? <div className="space-y-2">
        <p role="status" className="font-medium">{statusLabel[approved.status]}</p>
        <p className="whitespace-pre-wrap break-words text-muted-foreground">{approved.caption}</p>
        {approved.hashtags.length > 0 && <p className="break-words text-muted-foreground">{approved.hashtags.join(" ")}</p>}
        {approved.receipt && <p className="break-all text-xs text-muted-foreground">Test receipt {approved.receipt}</p>}
        {approved.lastError && <p role="alert" className="text-destructive">{approved.lastError}</p>}
        {test.enabled && approved.status === "failed" && <Button size="sm" variant="secondary" disabled={send.isPending}
          onClick={() => send.mutate({ action: "retry", body: { attempt: approved.attempts } })}>Retry simulation</Button>}
      </div> : test.enabled && <TelegramApprovalForm title={title} ready={!send.isPending}
        confirmation="I reviewed the saved video and the test post." submitLabel="Approve & simulate"
        onApprove={(caption, hashtags) => send.mutate({
          action: "approve", body: { archiveSha256: sha256, channel: test.channel, caption, hashtags },
        })} />}
    </section>
  );
}

export function TelegramApprovalForm({ title, draft, articleUrl, ready, confirmation, submitLabel, onApprove }: {
  title: string; draft?: Pick<TestApproval, "caption" | "hashtags"> | null; articleUrl?: string; ready: boolean;
  confirmation: string; submitLabel: string; onApprove: (caption: string, hashtags: string[]) => void;
}) {
  const [edited, setEdited] = useState<{ caption: string; tagText: string }>();
  const [reviewedCopy, setReviewedCopy] = useState<string>();
  const caption = edited?.caption ?? draft?.caption ?? title.slice(0, 950 - (articleUrl?.length ?? 0));
  const tagText = edited?.tagText ?? draft?.hashtags.join(" ") ?? "#ReelCast #MovieNews";
  const tags = tagText.split(/[\s,]+/).filter(Boolean);
  const hashtags = tags.filter((tag, index) => tags.findIndex((other) => other.toLowerCase() === tag.toLowerCase()) === index);
  const invalidTags = tags.some((tag) => !/^#[\p{L}\p{N}_]{1,60}$/u.test(tag)) || hashtags.length > 20;
  const link = articleUrl && !caption.split(/\s+/).includes(articleUrl) ? articleUrl : "";
  const copy = [caption.trim(), link, hashtags.join(" ")].filter(Boolean).join("\n\n");

  const reviewed = reviewedCopy === copy;

  function approve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (ready && reviewed && !invalidTags && caption.trim() && copy.length <= captionLimit) onApprove(caption, hashtags);
  }

  return (
    <form className="space-y-3" onSubmit={approve}>
      <label className="grid gap-1">
        Caption
        <Textarea rows={3} value={caption} maxLength={captionLimit} onChange={(event) => {
          setEdited({ caption: event.target.value, tagText });
          setReviewedCopy(undefined);
        }} />
      </label>
      <label className="grid gap-1">
        Hashtags
        <Input value={tagText} maxLength={1200} placeholder="#ReelCast #MovieNews" onChange={(event) => {
          setEdited({ caption, tagText: event.target.value });
          setReviewedCopy(undefined);
        }} />
      </label>
      {articleUrl && <p className="text-xs text-muted-foreground">
        ReelCast article link · <a className="break-all underline" href={articleUrl} target="_blank" rel="noreferrer">{articleUrl}</a>
      </p>}
      {articleUrl && <div className="rounded-md border bg-muted/30 p-2">
        <p className="mb-1 font-medium">Post preview</p>
        <p className="whitespace-pre-wrap break-words">{copy}</p>
      </div>}
      <p className="text-xs text-muted-foreground">
        {copy.length} / {captionLimit} characters including {articleUrl ? "the article link and hashtags" : "hashtags"}
      </p>
      {invalidTags && <p role="alert" className="text-destructive">Use up to 20 hashtags starting with #.</p>}
      <label className="flex items-start gap-2">
        <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={reviewed} disabled={!ready}
          onChange={(event) => setReviewedCopy(event.target.checked ? copy : undefined)} />
        {confirmation}
      </label>
      <Button type="submit" disabled={!reviewed || !ready || invalidTags || !caption.trim() || copy.length > captionLimit}>
        {submitLabel}
      </Button>
    </form>
  );
}
