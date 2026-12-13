import { useState, type FormEvent } from "react";
import { Mail } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Frequency = "daily" | "weekly" | "monthly";

export function DigestSubscribeForm() {
  const [email, setEmail] = useState("");
  const [frequency, setFrequency] = useState<Frequency>("daily");
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;

    setStatus("submitting");
    setMessage(null);
    try {
      const res = await fetch("/api/digests/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed, frequency }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        setStatus("error");
        setMessage(data.error ?? "Subscription failed. Please try again.");
        return;
      }
      setStatus("success");
      setMessage(
        data.message ??
          "If this email is eligible, a confirmation link has been sent. Please check your inbox.",
      );
      setEmail("");
    } catch {
      setStatus("error");
      setMessage("Network error. Please try again.");
    }
  }

  return (
    <div className="w-full border-b pb-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Mail className="size-4 text-primary" aria-hidden="true" />
            <span>Email Digest</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Top OTT &amp; cinema updates at 21:00 UTC. Weekly skips Daily; Monthly skips both.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-2 sm:flex-row sm:items-center"
          aria-label="Subscribe to ReelCast email digest"
        >
          <Input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            aria-label="Email address"
            className="h-9 w-full sm:w-56"
            disabled={status === "submitting"}
          />
          <select
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as Frequency)}
            aria-label="Digest frequency"
            disabled={status === "submitting"}
            className="h-9 rounded-md border border-input bg-background px-2.5 text-sm text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly (Sat)</option>
            <option value="monthly">Monthly (Last day)</option>
          </select>
          <Button type="submit" size="sm" className="h-9" disabled={status === "submitting"}>
            {status === "submitting" ? "Sending..." : "Subscribe"}
          </Button>
        </form>
      </div>

      {message ? (
        <p
          role="status"
          className={`mt-2 text-xs ${
            status === "error" ? "text-destructive" : "text-emerald-600 dark:text-emerald-400"
          }`}
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
