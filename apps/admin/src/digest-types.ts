export type DigestFrequency = "daily" | "weekly" | "monthly";
export type SubscriberStatus = "pending" | "active" | "unsubscribed" | "suppressed";
export type EmailKind = "confirm" | "reminder" | "test";

export const FREQUENCIES: ReadonlyArray<DigestFrequency> = ["daily", "weekly", "monthly"];
export const STATUSES: ReadonlyArray<SubscriberStatus> = [
  "active",
  "pending",
  "unsubscribed",
  "suppressed",
];

export interface DigestSummary {
  generatedAt: string;
  days: number;
  total: number;
  byStatus: Record<SubscriberStatus, number>;
  activeByFrequency: Record<DigestFrequency, number>;
  trend: Array<{
    day: string;
    signups: number;
    confirmed: number;
    unsubscribed: number;
    suppressed: number;
  }>;
  funnel: {
    signups: number;
    confirmSent: number;
    confirmFailed: number;
    remindersSent: number;
    confirmed: number;
    pending: number;
    oldestPendingAt: string | null;
  };
  sending: {
    paused: boolean;
    forcedByEnv: boolean;
    schedulerEnabled: boolean;
    next: { sendAt: string; frequency: DigestFrequency };
  };
  lastEdition: {
    id: string;
    frequency: DigestFrequency;
    windowEnd: string;
    status: string;
    sentAt: string | null;
  } | null;
}

export interface SubscriberRow {
  id: string;
  email: string;
  status: SubscriberStatus;
  frequencies: DigestFrequency[];
  createdAt: string;
  confirmedAt: string | null;
  unsubscribedAt: string | null;
  suppressedAt: string | null;
  suppressionReason: string | null;
  lastSentAt: string | null;
  sentCount: number;
}

export interface SubscriberDetail extends Omit<SubscriberRow, "sentCount"> {
  generation: number;
  events: Array<{
    type: string;
    frequency: string | null;
    metadata: Record<string, unknown>;
    createdAt: string;
  }>;
  deliveries: Array<{
    id: string;
    status: string;
    frequency: DigestFrequency;
    windowEnd: string;
    sentAt: string | null;
    lastError: string | null;
  }>;
  emails: Array<{
    id: string;
    kind: EmailKind;
    status: string;
    error: string | null;
    createdAt: string;
  }>;
}

export interface EditionRow {
  id: string;
  frequency: DigestFrequency;
  windowStart: string;
  windowEnd: string;
  status: string;
  subject: string | null;
  storyCount: number;
  sentAt: string | null;
  sent: number;
  queued: number;
  deferred: number;
  suppressed: number;
  cancelled: number;
  failed: number;
}

export interface EditionDetail {
  id: string;
  frequency: DigestFrequency;
  windowStart: string;
  windowEnd: string;
  status: string;
  subject: string | null;
  html: string | null;
  text: string | null;
  deliveries: Record<string, number>;
  problems: Array<{ id: string; email: string; status: string; lastError: string | null }>;
}

export interface EmailLogRow {
  id: string;
  kind: EmailKind;
  status: "sent" | "failed";
  frequency: DigestFrequency | null;
  error: string | null;
  email: string | null;
  createdAt: string;
}

export interface Paged<T> {
  data: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const istTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
});
const shortDay = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

export function istLabel(value: string | null | undefined): string {
  return value ? istTime.format(new Date(value)) + " IST" : "—";
}

export function dayLabel(value: string): string {
  return shortDay.format(new Date(value + (value.length === 10 ? "T00:00:00Z" : "")));
}

export function titleCase(value: string): string {
  return value ? value[0].toUpperCase() + value.slice(1) : value;
}

export function cadenceList(values: string[]): string {
  return values.length ? values.map(titleCase).join(", ") : "—";
}

export function percentOf(part: number, whole: number): string {
  return whole > 0 ? Math.round((part / whole) * 100) + "%" : "—";
}

/** "5 days", "3 hours": how long the oldest signup has been waiting. */
export function ageLabel(since: string | null, now: Date = new Date()): string {
  if (!since) return "—";
  const hours = Math.max(0, Math.floor((now.getTime() - new Date(since).getTime()) / 3_600_000));
  if (hours < 48) return hours === 1 ? "1 hour" : hours + " hours";
  return Math.floor(hours / 24) + " days";
}

export const STATUS_TONE: Record<string, string> = {
  active: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  sent: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  pending: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  queueing: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  frozen: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  unsubscribed: "bg-muted text-muted-foreground",
  skipped: "bg-muted text-muted-foreground",
  draft: "bg-muted text-muted-foreground",
  suppressed: "bg-red-500/15 text-red-700 dark:text-red-300",
  failed: "bg-red-500/15 text-red-700 dark:text-red-300",
};

export const EVENT_LABEL: Record<string, string> = {
  signup_requested: "Signup requested",
  confirmed: "Confirmed",
  frequency_changed: "Changed cadences",
  unsubscribed: "Unsubscribed",
  suppressed_bounce: "Suppressed (bounce)",
  suppressed_complaint: "Suppressed (complaint)",
};

export const LEAVE_REASON_LABEL: Record<string, string> = {
  too_many: "Too many emails",
  not_relevant: "Not relevant",
  use_site: "Reads the site instead",
  other: "Other",
};
