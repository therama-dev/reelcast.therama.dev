import type { ReelCastPublishing } from "./PublishOnReelCast";

export const platforms = {
  telegram: "Telegram",
  instagram: "Instagram Reels",
  facebook: "Facebook Reels",
  youtube: "YouTube Shorts",
  threads: "Threads",
  discord: "Discord",
  slack: "Slack",
  mastodon: "Mastodon",
  bluesky: "Bluesky",
} as const;
export type Platform = keyof typeof platforms;
export const destinations = Object.keys(platforms) as Platform[];
export const schedulablePlatforms = new Set<Platform>(["facebook", "threads", "youtube"]);
export const shortFormPlatforms: Platform[] = ["instagram", "facebook", "youtube", "threads"];
export const communityPlatforms: Platform[] = ["telegram", "discord", "slack"];
export const microblogPlatforms: Platform[] = ["mastodon", "bluesky"];

function formatIstLocalInput(date: Date) {
  const ist = new Date(date.getTime() + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 16);
}

export function istPresetLocal(preset: "1h" | "tonight" | "tomorrow"): string {
  const now = new Date();
  if (preset === "1h") {
    return formatIstLocalInput(new Date(now.getTime() + 60 * 60 * 1000));
  }
  const istNow = new Date(now.getTime() + 330 * 60 * 1000);
  const target = new Date(istNow);
  if (preset === "tonight") {
    target.setUTCHours(20, 0, 0, 0);
    if (target.getTime() <= istNow.getTime() + 10 * 60 * 1000) {
      target.setUTCDate(target.getUTCDate() + 1);
    }
  } else {
    target.setUTCDate(target.getUTCDate() + 1);
    target.setUTCHours(9, 0, 0, 0);
  }
  return target.toISOString().slice(0, 16);
}
type Upload = "threads" | "discord" | "slack" | "mastodon" | "bluesky";
type YoutubeDraft = { title: string; description: string; tags: string[]; categoryId: "1" | "24" };
export type Eligibility = {
  eligible: boolean;
  reason: string | null;
  maxBytes: number;
  minSeconds: number;
  maxSeconds: number;
};
export type StudioJob = {
  id: string;
  title: string;
  voice: string;
  audioSpeed?: number;
  articleId: string;
  articleUrl: string | null;
  shortArticleUrl: string | null;
  artifact: { duration: number; bytes: number } | null;
  archiveAssets: { video?: { sha256: string }; manifest?: { sha256: string } } | null;
  eligibility: Partial<Record<Platform | "reelcast", Eligibility>> | null;
  reelcast: ReelCastPublishing | null;
  telegramChannel: { channel: string; title: string } | null;
  telegram: { enabled: boolean };
  metaReels:
    { destination: "instagram" | "facebook"; enabled: boolean; accountId: string | null }[] | null;
  youtubeTest: {
    enabled: boolean;
    channelId: string | null;
    manifestSha256: string | null;
    draft: YoutubeDraft;
  } | null;
  socialUploads:
    | {
        destination: Upload;
        target: string | null;
        accountLabel: string | null;
        enabled: boolean;
        draft: { message: string; detail: string };
        limits: { message: number; detail: number };
      }[]
    | null;
  socialMetadata: {
    enabled: boolean;
    status: string;
    lastError: string | null;
    drafts: {
      telegram: { caption: string; hashtags: string[] };
      instagram: { text: string };
      facebook: { text: string };
    } | null;
  } | null;
};

export function canAbortGeneration(job: { status: string; archiveStatus: string }) {
  return (
    ["queued", "running"].includes(job.status) ||
    (job.status === "completed" && ["pending", "archiving"].includes(job.archiveStatus))
  );
}

export type StudioEdit = {
  text?: string;
  tags?: string;
  detail?: string;
  title?: string;
  audience?: string;
  categoryId?: "1" | "24";
  scheduleTime?: string;
};

export function scheduleUtc(value: string) {
  if (!value) return null;
  const timestamp = Date.parse(value + ":00+05:30");
  return Number.isFinite(timestamp) && timestamp > Date.now()
    ? new Date(timestamp).toISOString()
    : null;
}
type Account = { label: string; ready: boolean };

export function platformAccount(job: StudioJob, platform: Platform): Account {
  if (platform === "telegram") {
    const channel = job.telegramChannel?.channel;
    return {
      label: channel ?? "Telegram channel",
      ready: Boolean(channel && job.telegram.enabled),
    };
  }
  if (platform === "instagram" || platform === "facebook") {
    const account = job.metaReels?.find((reel) => reel.destination === platform);
    return {
      label: account?.accountId ?? "Meta account",
      ready: Boolean(account?.enabled && account.accountId),
    };
  }
  if (platform === "youtube") {
    const account = job.youtubeTest;
    return {
      label: account?.channelId ?? "YouTube channel",
      ready: Boolean(account?.enabled && account.channelId),
    };
  }
  const account = job.socialUploads?.find((upload) => upload.destination === platform);
  return {
    label: account?.accountLabel ?? "Destination account",
    ready: Boolean(account?.enabled && account.target),
  };
}

export function appendLink(text: string, url: string) {
  return text.split(/\s+/).includes(url) ? text : [text, url].filter(Boolean).join("\n\n");
}
const bytes = (value: string) => new TextEncoder().encode(value).length;
const graphemes = new Intl.Segmenter();
const split = (text: string) =>
  text
    .split(/\n/)
    .map((tag) => tag.trim())
    .filter(Boolean);

export function platformDraft(job: StudioJob, platform: Platform, edit: StudioEdit = {}) {
  const url = job.shortArticleUrl ?? "";
  const blocked = !url
    ? "The ReelCast short link is unavailable."
    : job.eligibility?.[platform]?.eligible === false
      ? job.eligibility[platform]?.reason
      : !platformAccount(job, platform).ready
        ? "Publishing is unavailable for this account."
        : undefined;
  if (platform === "telegram") {
    const draft = job.socialMetadata?.drafts?.telegram;
    const text = edit.text ?? draft?.caption ?? job.title;
    const tags = edit.tags ?? draft?.hashtags.join("\n") ?? "";
    const seen = new Set<string>();
    const hashtags = tags.split(/\s+/).filter((tag) => {
      if (!tag || seen.has(tag.toLowerCase())) return false;
      seen.add(tag.toLowerCase());
      return true;
    });
    const caption = text.trim();
    const preview = [appendLink(caption, url), hashtags.join(" ")].filter(Boolean).join("\n\n");
    const valid = Boolean(
      caption &&
      hashtags.length <= 20 &&
      hashtags.every((tag) => /^#[\p{L}\p{N}_]{1,60}$/u.test(tag)) &&
      preview.length <= 1024,
    );
    return {
      text,
      tags,
      preview,
      size: preview.length,
      max: 1024,
      valid,
      blocked,
      copy: { channel: job.telegramChannel?.channel, caption, hashtags },
    };
  }
  if (platform === "instagram" || platform === "facebook") {
    const text = edit.text ?? job.socialMetadata?.drafts?.[platform]?.text ?? job.title;
    const preview = appendLink(text.trim(), url);
    const reel = job.metaReels?.find((account) => account.destination === platform);
    return {
      text,
      preview,
      size: preview.length,
      max: 2200,
      valid: Boolean(text.trim() && preview.length <= 2200),
      blocked,
      copy: { accountId: reel?.accountId, text: text.trim() },
    };
  }
  if (platform === "youtube") {
    const account = job.youtubeTest;
    const title = edit.title ?? account?.draft.title ?? "";
    const text = edit.text ?? account?.draft.description ?? "";
    const tags = edit.tags ?? account?.draft.tags.join("\n") ?? "";
    const categoryId = edit.categoryId ?? account?.draft.categoryId ?? "24";
    const audience = edit.audience ?? "general";
    const list = Array.from(new Set(split(tags)));
    const preview = appendLink(text.trim(), url);
    const tagBytes = list.reduce(
      (total, tag, index) => total + bytes(tag) + (tag.includes(" ") ? 2 : 0) + (index ? 1 : 0),
      0,
    );
    const valid = Boolean(
      title.trim() &&
      title.trim().length <= 100 &&
      text.trim() &&
      audience &&
      bytes(preview) <= 5000 &&
      tagBytes <= 500 &&
      list.length <= 30 &&
      list.every((tag) => tag.length <= 100) &&
      ![title, text, ...list].some((part) => /[<>]/.test(part)),
    );
    return {
      text,
      title,
      tags,
      categoryId,
      audience,
      preview,
      size: bytes(preview),
      max: 5000,
      valid,
      blocked,
      copy: {
        channelId: account?.channelId,
        manifestSha256: account?.manifestSha256,
        copy: {
          title: title.trim(),
          description: text.trim(),
          tags: list,
          categoryId,
          madeForKids: audience === "children",
        },
      },
    };
  }
  const upload = job.socialUploads?.find((account) => account.destination === platform);
  const text = edit.text ?? upload?.draft.message ?? "";
  const detail = edit.detail ?? upload?.draft.detail ?? "";
  const preview = appendLink(text.trim(), url);
  const size =
    platform === "threads"
      ? bytes(preview)
      : platform === "bluesky"
        ? Array.from(graphemes.segment(preview)).length
        : preview.length;
  const max = upload?.limits.message ?? 0;
  const validDetail =
    platform === "threads"
      ? !detail.trim() || /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'-]{0,49}$/u.test(detail.trim())
      : !!detail.trim();
  return {
    text,
    detail,
    preview,
    size,
    max,
    valid: Boolean(
      text.trim() &&
      size <= max &&
      (platform !== "bluesky" || bytes(preview) <= 3000) &&
      validDetail &&
      detail.trim().length <= (upload?.limits.detail ?? 0),
    ),
    blocked,
    copy: { target: upload?.target, message: text.trim(), detail: detail.trim() },
  };
}
