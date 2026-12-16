export type DigestFrequency = "daily" | "weekly" | "monthly";
export type LinkState = "valid" | "used" | "expired" | "invalid";

export interface TokenInfo {
  scope: "confirm" | "preferences" | "unsubscribe" | null;
  state: LinkState;
  email: string | null;
  status: string | null;
  frequencies: DigestFrequency[];
  targetFrequencies: DigestFrequency[];
}

export const FREQUENCY_COPY: Record<DigestFrequency, string> = {
  daily: "Daily, every night",
  weekly: "Weekly, on Saturdays",
  monthly: "Monthly, on the last day of the month",
};

export const LEAVE_REASONS: ReadonlyArray<{ id: string; label: string }> = [
  { id: "too_many", label: "Too many emails" },
  { id: "not_relevant", label: "Not relevant to me" },
  { id: "use_site", label: "I read the site instead" },
  { id: "other", label: "Other" },
];

export function cadenceNames(values: DigestFrequency[]): string {
  const names = values.map((v) => v.charAt(0).toUpperCase() + v.slice(1));
  return names.length > 1
    ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1]
    : (names[0] ?? "");
}

/** The first digest goes out at 21:00 UTC; readers here mostly live in India. */
export function nextSendLabel(now: Date = new Date()): string {
  const send = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 21));
  if (send <= now) send.setUTCDate(send.getUTCDate() + 1);
  const time = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
  }).format(send);
  const day = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
  }).format(send);
  return `${day} at ${time} IST`;
}
