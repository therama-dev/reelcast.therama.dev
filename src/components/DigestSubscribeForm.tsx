import { useState, type FormEvent } from "react";
import { Mail } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function DigestSubscribeForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;
    await subscribe(trimmed);
  }

  async function subscribe(trimmed: string, again = false) {
    setStatus("submitting");
    setMessage(null);
    try {
      const res = await fetch("/api/digests/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed, frequency: "daily" }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        setStatus("error");
        setMessage(data.error ?? "Subscription failed. Please try again.");
        return;
      }
      setStatus("success");
      setMessage(null);
      setSentTo(trimmed);
      setResent(again);
      setEmail("");
    } catch {
      setStatus("error");
      setMessage("Network error. Please try again.");
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-1.5"
        aria-label="Subscribe to ReelCast email digest"
      >
        <div className="relative flex-1 sm:flex-initial">
          <Mail
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email digest"
            aria-label="Email address"
            className="h-8 w-full pl-8 text-xs sm:w-48 md:text-xs"
            disabled={status === "submitting"}
          />
        </div>
        <Button
          type="submit"
          size="sm"
          className="h-8 px-3 text-xs"
          disabled={status === "submitting"}
        >
          {status === "submitting" ? "Sending..." : "Subscribe"}
        </Button>
      </form>

      {status === "success" && sentTo ? (
        <div role="status" className="flex flex-col gap-1 text-xs text-muted-foreground">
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
            onClick={() => subscribe(sentTo, true)}
          >
            Resend email
          </button>
        </div>
      ) : null}

      {message ? (
        <p
          role="status"
          className={`text-xs ${
            status === "error" ? "text-destructive" : "text-emerald-600 dark:text-emerald-400"
          }`}
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
