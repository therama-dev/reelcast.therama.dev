import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import {
  FREQUENCY_COPY,
  LEAVE_REASONS,
  cadenceNames,
  nextSendLabel,
  type DigestFrequency,
  type TokenInfo,
} from "./digest-links";

async function post(
  path: string,
  body: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Network error. Please try again." } };
  }
}

function useTokenInfo(token: string | undefined) {
  const [info, setInfo] = useState<TokenInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!token) {
      setInfo({
        scope: null,
        state: "invalid",
        email: null,
        status: null,
        frequencies: [],
        targetFrequencies: [],
      });
      return;
    }
    let live = true;
    fetch(`/api/digests/manage?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const body = (await res.json().catch(() => null)) as {
          data?: TokenInfo;
          error?: string;
        } | null;
        if (!live) return;
        const d = body?.data;
        if (d?.state)
          setInfo({
            scope: d.scope ?? null,
            state: d.state,
            email: d.email ?? null,
            status: d.status ?? null,
            frequencies: d.frequencies ?? [],
            targetFrequencies: d.targetFrequencies ?? [],
          });
        else
          setError(
            body?.error ?? "We couldn't check this link right now. Please try again shortly.",
          );
      })
      .catch(
        () => live && setError("We couldn't check this link right now. Please try again shortly."),
      );
    return () => {
      live = false;
    };
  }, [token]);
  return { info, error };
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-col px-4 py-14">
      <section
        className="flex flex-col gap-4 rounded-2xl border bg-card p-6 shadow-sm sm:p-8"
        aria-labelledby="digest-heading"
      >
        <h1
          id="digest-heading"
          className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
        >
          {title}
        </h1>
        {children}
      </section>
    </main>
  );
}

function Lead({ children }: { children: ReactNode }) {
  return <p className="text-[15px] leading-relaxed text-muted-foreground">{children}</p>;
}

function Back() {
  return (
    <Link to="/" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
      Back to Reelcast
    </Link>
  );
}

function Loading() {
  return (
    <Card title="One moment">
      <Lead>Checking your link…</Lead>
    </Card>
  );
}

function Broken({ message }: { message: string }) {
  return (
    <Card title="Something went wrong">
      <p role="alert" className="text-[15px] text-destructive">
        {message}
      </p>
      <Back />
    </Card>
  );
}

function ExpiredLink({ kind }: { kind: "confirm" | "manage" }) {
  return (
    <Card title="This link has expired">
      <Lead>
        {kind === "confirm"
          ? "Confirmation links work for a few days. Enter your email in the site footer again and we'll send you a fresh one."
          : "Open the link in your most recent Reelcast digest email instead."}
      </Lead>
      <Back />
    </Card>
  );
}

export function DigestConfirmPage({ token }: { token?: string | undefined }) {
  const { info, error } = useTokenInfo(token);
  const [result, setResult] = useState<"idle" | "busy" | "done" | "expired" | "blocked" | "error">(
    "idle",
  );
  const [message, setMessage] = useState("");

  if (error) return <Broken message={error} />;
  if (!info) return <Loading />;
  if (result === "done" || (info.state === "used" && info.status === "active")) {
    return (
      <Card title="You're in">
        <Lead>
          Your first digest arrives {nextSendLabel()}. Add reelcast@therama.dev to your contacts so
          it lands in your inbox.
        </Lead>
        <Back />
      </Card>
    );
  }
  if (result === "blocked" || info.status === "suppressed") {
    return (
      <Card title="We can't send to this address">
        <Lead>
          Earlier emails to this address bounced or were reported, so it can't be subscribed.
        </Lead>
        <Back />
      </Card>
    );
  }
  if (result === "expired" || info.state !== "valid" || info.scope !== "confirm")
    return <ExpiredLink kind="confirm" />;

  async function confirm() {
    setResult("busy");
    const res = await post("/api/digests/confirm", { token });
    if (res.ok) setResult("done");
    else if (res.status === 410) setResult("expired");
    else if (res.status === 403) setResult("blocked");
    else {
      setResult("error");
      setMessage(String(res.data["error"] ?? "Please try again."));
    }
  }

  const cadences = info.targetFrequencies.length
    ? info.targetFrequencies
    : (["daily"] as DigestFrequency[]);
  return (
    <Card title="Confirm your digest">
      <Lead>
        Start sending the Reelcast{" "}
        <strong className="text-foreground">{cadenceNames(cadences)}</strong> digest to{" "}
        <strong className="text-foreground">{info.email}</strong>?
      </Lead>
      <Button
        size="lg"
        className="h-12 text-base font-bold"
        onClick={confirm}
        disabled={result === "busy"}
      >
        {result === "busy" ? "Confirming…" : "Yes, confirm my subscription"}
      </Button>
      {result === "error" && (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        Didn't sign up? Close this page and nothing happens.
      </p>
    </Card>
  );
}

export function DigestUnsubscribePage({ token }: { token?: string | undefined }) {
  const { info, error } = useTokenInfo(token);
  const [result, setResult] = useState<"idle" | "busy" | "done" | "expired" | "error">("idle");
  const [message, setMessage] = useState("");
  const [reason, setReason] = useState<string | null>(null);

  if (error) return <Broken message={error} />;
  if (!info) return <Loading />;

  if (result === "done" || (info.state === "valid" && info.status === "unsubscribed")) {
    const pick = async (id: string) => {
      setReason(id);
      await post("/api/digests/reason", { token, reason: id });
    };
    return (
      <Card title="You're unsubscribed">
        <Lead>
          We won't send any more digests to {info.email}. Any digest already on its way has been
          cancelled.
        </Lead>
        {result === "done" && (
          <div className="flex flex-col gap-2 border-t pt-4">
            <p className="text-sm text-foreground">Optional: what made you leave?</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Reason for leaving">
              {LEAVE_REASONS.map((r) => (
                <Button
                  key={r.id}
                  size="sm"
                  variant={reason === r.id ? "default" : "outline"}
                  aria-pressed={reason === r.id}
                  onClick={() => pick(r.id)}
                >
                  {r.label}
                </Button>
              ))}
            </div>
            {reason && (
              <p role="status" className="text-sm text-muted-foreground">
                Thanks, noted.
              </p>
            )}
          </div>
        )}
        <Back />
      </Card>
    );
  }
  if (
    result === "expired" ||
    info.state !== "valid" ||
    (info.scope !== "unsubscribe" && info.scope !== "preferences")
  ) {
    return <ExpiredLink kind="manage" />;
  }

  async function unsubscribe() {
    setResult("busy");
    const res = await post("/api/digests/unsubscribe", { token });
    if (res.ok) setResult("done");
    else if (res.status === 410) setResult("expired");
    else {
      setResult("error");
      setMessage(String(res.data["error"] ?? "Please try again."));
    }
  }

  return (
    <Card title="Unsubscribe?">
      <Lead>
        Stop all Reelcast digest emails to <strong className="text-foreground">{info.email}</strong>
        .
      </Lead>
      <Button
        size="lg"
        className="h-12 text-base font-bold"
        onClick={unsubscribe}
        disabled={result === "busy"}
      >
        {result === "busy" ? "Unsubscribing…" : "Unsubscribe"}
      </Button>
      {result === "error" && (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}
      <Link
        to="/digest/preferences"
        search={token ? { token } : {}}
        className="self-start text-sm font-semibold text-primary underline underline-offset-4"
      >
        Or just get fewer emails
      </Link>
    </Card>
  );
}

export function DigestPreferencesPage({ token }: { token?: string | undefined }) {
  const { info, error } = useTokenInfo(token);
  const [chosen, setChosen] = useState<DigestFrequency[] | null>(null);
  const [result, setResult] = useState<"idle" | "busy" | "saved" | "expired" | "error">("idle");
  const [message, setMessage] = useState("");

  if (error) return <Broken message={error} />;
  if (!info) return <Loading />;
  if (
    result === "expired" ||
    info.state !== "valid" ||
    (info.scope !== "unsubscribe" && info.scope !== "preferences")
  ) {
    return <ExpiredLink kind="manage" />;
  }
  if (info.status === "suppressed") {
    return (
      <Card title="We can't send to this address">
        <Lead>
          Earlier emails to this address bounced or were reported, so digests are stopped.
        </Lead>
        <Back />
      </Card>
    );
  }

  const selected = chosen ?? info.frequencies;
  const toggle = (f: DigestFrequency) =>
    setChosen(selected.includes(f) ? selected.filter((x) => x !== f) : [...selected, f]);

  async function save() {
    setResult("busy");
    const res = await post("/api/digests/preferences", { token, frequencies: selected });
    if (res.ok) {
      setResult("saved");
      setMessage(
        selected.length
          ? `Saved. You'll get the ${cadenceNames(selected)} digest.`
          : "Saved. You're unsubscribed from all digests.",
      );
    } else if (res.status === 410) setResult("expired");
    else {
      setResult("error");
      setMessage(String(res.data["error"] ?? "Please try again."));
    }
  }

  return (
    <Card title="How often?">
      <Lead>
        Digests for <strong className="text-foreground">{info.email}</strong>
      </Lead>
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Digest cadences</legend>
        {(Object.keys(FREQUENCY_COPY) as DigestFrequency[]).map((f) => (
          <label
            key={f}
            className="flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-[15px] text-foreground"
          >
            <input
              type="checkbox"
              className="size-4"
              checked={selected.includes(f)}
              onChange={() => toggle(f)}
            />
            {FREQUENCY_COPY[f]}
          </label>
        ))}
      </fieldset>
      <Button
        size="lg"
        className="h-12 text-base font-bold"
        onClick={save}
        disabled={result === "busy"}
      >
        {result === "busy" ? "Saving…" : "Save"}
      </Button>
      {result === "saved" && (
        <p role="status" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}
      {result === "error" && (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}
      {result !== "saved" && (
        <p className="text-sm text-muted-foreground">Untick all three to stop every digest.</p>
      )}
      <Back />
    </Card>
  );
}
