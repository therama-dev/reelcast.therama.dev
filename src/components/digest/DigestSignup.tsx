import { useId, useState, type FormEvent } from "react";
import { Mail } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { DigestFrequency } from "./digest-links";
import { useDigestSignup } from "./use-digest-signup";

/**
 * The one email digest signup for the whole app. Drop it anywhere a reader might want more:
 *
 *   <DigestSignup />                       card, for the end of an article or a page section
 *   <DigestSignup variant="banner" />      wide strip, for list pages (news, calendar, OTT)
 *   <DigestSignup variant="inline" />      one row, for the footer, headers and tight spaces
 *
 * It owns the whole flow: cadence choice, POST /api/digests/signup, the "check your inbox" message
 * and the Resend button. Each instance is independent, so several can sit on one page.
 */
export type DigestSignupVariant = "card" | "banner" | "inline";

export interface DigestSignupProps {
  variant?: DigestSignupVariant;
  /** Heading for card and banner. Keep it reader-facing; never name data providers. */
  title?: string;
  description?: string;
  /** Cadences ticked at first. Card and banner let the reader change them; inline always sends these. */
  defaultFrequencies?: DigestFrequency[];
  /** Show the cadence choice. Defaults to true for card and banner, false for inline. */
  showFrequencies?: boolean;
  className?: string;
}

const CADENCES: ReadonlyArray<{ id: DigestFrequency; label: string; hint: string }> = [
  { id: "daily", label: "Daily", hint: "every night" },
  { id: "weekly", label: "Weekly", hint: "Saturdays" },
  { id: "monthly", label: "Monthly", hint: "month end" },
];

export function DigestSignup({
  variant = "card",
  title = "Get the Reelcast digest",
  description = "New releases, streaming dates and the stories worth your time, in one email. Pick how often.",
  defaultFrequencies = variant === "inline" ? ["daily"] : ["weekly"],
  showFrequencies = variant !== "inline",
  className,
}: DigestSignupProps) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [frequencies, setFrequencies] = useState<DigestFrequency[]>(defaultFrequencies);
  const { status, error, sentTo, resent, subscribe } = useDigestSignup();
  const busy = status === "submitting";
  const chosen = showFrequencies ? frequencies : defaultFrequencies;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || chosen.length === 0) return;
    if (await subscribe(trimmed, chosen)) setEmail("");
  }

  function toggle(value: DigestFrequency) {
    setFrequencies((current) =>
      current.includes(value)
        ? current.filter((f) => f !== value)
        : CADENCES.map((c) => c.id).filter((f) => f === value || current.includes(f)),
    );
  }

  const inline = variant === "inline";

  const confirmation =
    status === "success" && sentTo ? (
      <div
        role="status"
        className={cn("flex flex-col gap-1 text-muted-foreground", inline ? "text-xs" : "text-sm")}
      >
        <p className="font-semibold text-emerald-600 dark:text-emerald-400">
          {resent ? "Sent again. " : ""}Check your inbox to confirm.
        </p>
        <p>
          A confirmation link is on its way to <span className="text-foreground">{sentTo}</span>{" "}
          from reelcast@therama.dev. Tap it within 3 days to start your digest. Not there after a
          minute? Look in Promotions or Spam.
        </p>
        <button
          type="button"
          className="self-start font-semibold text-primary underline underline-offset-2"
          onClick={() => subscribe(sentTo, chosen, true)}
          disabled={busy}
        >
          Resend email
        </button>
      </div>
    ) : null;

  const errorLine =
    status === "error" && error ? (
      <p role="alert" className={cn("text-destructive", inline ? "text-xs" : "text-sm")}>
        {error}
      </p>
    ) : null;

  const cadencePicker = showFrequencies ? (
    <fieldset className="flex flex-wrap gap-1.5" disabled={busy}>
      <legend className="sr-only">How often</legend>
      {CADENCES.map((c) => {
        const on = frequencies.includes(c.id);
        return (
          <label
            key={c.id}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors",
              "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
              on
                ? "border-primary bg-primary/10 font-semibold text-foreground"
                : "text-muted-foreground hover:bg-muted",
            )}
          >
            <input type="checkbox" className="sr-only" checked={on} onChange={() => toggle(c.id)} />
            {c.label}
            <span className="font-normal text-muted-foreground">· {c.hint}</span>
          </label>
        );
      })}
    </fieldset>
  ) : null;

  const form = (
    <form
      onSubmit={handleSubmit}
      className={cn(
        "flex items-center gap-1.5",
        !inline && "flex-col items-stretch gap-2 sm:flex-row",
      )}
      aria-label={inline ? "Subscribe to ReelCast email digest" : undefined}
      aria-labelledby={inline ? undefined : `${id}-title`}
    >
      <div className={cn("relative", inline ? "flex-1 sm:flex-initial" : "flex-1")}>
        <Mail
          className={cn(
            "pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground",
            inline ? "left-2.5 size-3.5" : "left-3 size-4",
          )}
          aria-hidden="true"
        />
        <Input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={inline ? "Email digest" : "you@example.com"}
          aria-label="Email address"
          className={inline ? "h-8 w-full pl-8 text-xs sm:w-48 md:text-xs" : "h-10 pl-9"}
          disabled={busy}
        />
      </div>
      <Button
        type="submit"
        size={inline ? "sm" : "default"}
        className={inline ? "h-8 px-3 text-xs" : "h-10 px-5"}
        disabled={busy || chosen.length === 0}
      >
        {busy ? "Sending..." : "Subscribe"}
      </Button>
    </form>
  );

  if (inline) {
    return (
      <div className={cn("flex flex-col gap-1", className)} data-digest-signup="inline">
        {form}
        {confirmation}
        {errorLine}
      </div>
    );
  }

  const done = status === "success" && sentTo;
  return (
    <section
      aria-labelledby={`${id}-title`}
      data-digest-signup={variant}
      className={cn(
        "rounded-lg border bg-card p-5 sm:p-6",
        variant === "banner" && "sm:flex sm:items-start sm:justify-between sm:gap-8",
        className,
      )}
    >
      <div className={cn("flex flex-col gap-1.5", variant === "banner" && "sm:max-w-sm")}>
        <h2 id={`${id}-title`} className="font-display text-lg font-semibold leading-tight">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div className={cn("mt-4 flex flex-col gap-3", variant === "banner" && "sm:mt-0 sm:flex-1")}>
        {done ? (
          confirmation
        ) : (
          <>
            {cadencePicker}
            {form}
            {showFrequencies && frequencies.length === 0 ? (
              <p className="text-xs text-muted-foreground">Pick at least one.</p>
            ) : null}
            {errorLine}
            <p className="text-xs text-muted-foreground">
              Free. One click to unsubscribe from any email.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
