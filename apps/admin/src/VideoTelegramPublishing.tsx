import { useMutation } from "@tanstack/react-query";
import { useAdminSession } from "./AdminSession";
import { api } from "./queries";
import { TelegramApprovalForm } from "./VideoTelegramTest";

export const telegramStatusLabel = {
  queued: "Telegram publication queued",
  sending: "Uploading to Telegram",
  sent: "Posted to Telegram",
  failed: "Telegram publication failed",
  unconfirmed: "Telegram publication unconfirmed",
};

export type TelegramHistory = { status: keyof typeof telegramStatusLabel; url: string | null };
type Publication = TelegramHistory & {
  channel: string; caption: string; hashtags: string[]; articleUrl?: string | null; imported: boolean; lastError: string | null;
};
export type TelegramPublishing = {
  enabled: boolean; eligible?: boolean; articleUrl?: string | null; publication: Publication | null;
};
export type TelegramChannel = { channel: string; title: string };

export function telegramActive(publication?: TelegramHistory | null) {
  return publication?.status === "queued" || publication?.status === "sending";
}

export function VideoTelegramPublishing({ jobId, title, sha256, channel, telegram, played, draft, onChange }: {
  jobId: string; title: string; sha256?: string; channel?: TelegramChannel | null; telegram: TelegramPublishing;
  played: boolean; draft?: Pick<Publication, "caption" | "hashtags"> | null; onChange: () => Promise<unknown>;
}) {
  const { csrf } = useAdminSession();
  const send = useMutation({
    mutationFn: (copy: { caption: string; hashtags: string[] }) => api<{ data: Publication }>(
      "v2/editorial/videos/jobs/" + encodeURIComponent(jobId) + "/telegram/approve", {
        method: "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ ...copy, archiveSha256: sha256, channel: channel?.channel, articleUrl: telegram.articleUrl }),
      },
    ),
    onSuccess: onChange,
  });
  const publication = telegram.publication ?? send.data?.data;
  const ready = telegram.enabled && telegram.eligible !== false && Boolean(channel && sha256 && telegram.articleUrl);

  return (
    <section aria-label="Telegram publishing" className="space-y-3 rounded-lg border p-3 text-sm">
      <h4 className="font-semibold">Telegram publishing</h4>
      <p>{publication?.channel ?? channel?.channel}</p>
      {send.isError && <p role="alert" className="text-destructive">{send.error.message}</p>}
      {publication ? <>
        <p role="status" className="font-medium">{telegramStatusLabel[publication.status]}</p>
        <p className="whitespace-pre-wrap break-words text-muted-foreground">{publication.caption}</p>
        {publication.articleUrl && !publication.caption.split(/\s+/).includes(publication.articleUrl) &&
          <a className="block break-all underline" href={publication.articleUrl} target="_blank"
            rel="noreferrer">{publication.articleUrl}</a>}
        {publication.hashtags.length > 0 && <p className="break-words text-muted-foreground">{publication.hashtags.join(" ")}</p>}
        {publication.url && <a className="inline-block underline" href={publication.url} target="_blank"
          rel="noreferrer">View Telegram post</a>}
        {publication.imported && <p className="text-xs text-muted-foreground">Imported from an existing Telegram post.</p>}
        {publication.lastError && <p role="alert" className="text-destructive">{publication.lastError}</p>}
      </> : ready ? <>
        {!played && <p className="text-muted-foreground">Play the saved video to enable approval.</p>}
        <TelegramApprovalForm title={title} draft={draft} articleUrl={telegram.articleUrl ?? undefined} ready={played && !send.isPending}
          confirmation="I reviewed the saved video and copy and approve posting to this channel."
          submitLabel="Approve & publish to Telegram" onApprove={(caption, hashtags) => send.mutate({ caption, hashtags })} />
      </> : <p className="text-muted-foreground">
        {telegram.eligible === false ? "This video exceeds Telegram’s media limits."
          : telegram.enabled && !telegram.articleUrl ? "A ReelCast short link is required for publishing."
            : "Telegram publishing is paused."}
      </p>}
    </section>
  );
}
