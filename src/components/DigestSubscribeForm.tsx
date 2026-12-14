import { useState, type FormEvent } from "react";
import { Mail } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function DigestSubscribeForm() {
  const [email, setEmail] = useState("");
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
        body: JSON.stringify({ email: trimmed, frequency: "daily" }),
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
        <Button type="submit" size="sm" className="h-8 px-3 text-xs" disabled={status === "submitting"}>
          {status === "submitting" ? "Sending..." : "Subscribe"}
        </Button>
      </form>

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
