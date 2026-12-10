import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EditorialPanel } from "./EditorialPanel";
import { StatusPage } from "./StatusPage";
import { api, ApiError } from "./queries";
import "./styles.css";

const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
type Session = { authenticated: true; csrf: string };

function Admin() {
  const [session, setSession] = useState<Session | null>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [editorial, setEditorial] = useState(false);

  useEffect(() => {
    const expire = () => {
      setSession(null);
      cache.clear();
    };
    window.addEventListener("admin-session-expired", expire);
    api<Session>("session").then(setSession).catch((err) => {
      if (!(err instanceof ApiError && err.status === 401)) setError(err.message);
      setSession(null);
    });
    return () => window.removeEventListener("admin-session-expired", expire);
  }, []);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const details = new FormData(form);
    setPending(true);
    setError("");
    try {
      setSession(await api<Session>("login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: details.get("username"), password: details.get("password") }),
      }));
      form.reset();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }

  async function signOut() {
    if (!session) return;
    try {
      await api("logout", { method: "POST", headers: { "x-csrf-token": session.csrf } });
      cache.clear();
      setSession(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (session === undefined) return <p className="p-8" role="status">Connecting to Reelcast Admin…</p>;
  if (session) return (
    <>
      {error && <p role="alert" className="p-4 text-destructive">{error}</p>}
      <div className="mx-auto max-w-6xl px-4 pt-5">
        <Button variant="outline" onClick={() => setEditorial((open) => !open)} aria-pressed={editorial}>
          {editorial ? "Operations dashboard" : "Reelcast originals"}
        </Button>
        {editorial && <EditorialPanel csrf={session.csrf} />}
      </div>
      {!editorial && <Suspense fallback={<p className="p-8" role="status">Loading operations…</p>}>
        <StatusPage onSignOut={() => void signOut()} />
      </Suspense>}
    </>
  );

  return (
    <main className="mx-auto mt-20 max-w-sm px-4">
      <h1 className="mb-5 font-display text-3xl font-semibold">Reelcast Admin</h1>
      <form className="grid gap-4" onSubmit={signIn}>
        <label className="grid gap-1.5">Username<Input name="username" autoComplete="username" required /></label>
        <label className="grid gap-1.5">Password<Input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</Button>
      </form>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={cache}><Admin /></QueryClientProvider>,
);
