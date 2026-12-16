import { useState } from "react";

import type { DigestFrequency } from "./digest-links";

type Status = "idle" | "submitting" | "success" | "error";

/** Signup state and the request, shared by every variant. */
export function useDigestSignup() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  async function subscribe(email: string, frequencies: DigestFrequency[], again = false) {
    setStatus("submitting");
    setError(null);
    try {
      const res = await fetch("/api/digests/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, frequencies }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setStatus("error");
        setError(data.error ?? "Subscription failed. Please try again.");
        return false;
      }
      setStatus("success");
      setSentTo(email);
      setResent(again);
      return true;
    } catch {
      setStatus("error");
      setError("Network error. Please try again.");
      return false;
    }
  }

  return { status, error, sentTo, resent, subscribe };
}
