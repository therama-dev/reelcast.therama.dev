import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConnectivityPanel } from "./ConnectivityPanel";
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
  const [view, setView] = useState<"operations" | "editorial" | "connectivity">("operations");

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
      <nav aria-label="Reelcast Admin" className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 border-b px-4 py-3">
        <span className="mr-3 font-display font-semibold">Reelcast Admin</span>
        <Button size="sm" variant={view === "operations" ? "secondary" : "ghost"}
          onClick={() => setView("operations")} aria-pressed={view === "operations"}>Operations</Button>
        <Button size="sm" variant={view === "editorial" ? "secondary" : "ghost"}
          onClick={() => setView("editorial")} aria-pressed={view === "editorial"}>Reelcast originals</Button>
        <Button size="sm" variant={view === "connectivity" ? "secondary" : "ghost"}
          onClick={() => setView("connectivity")} aria-pressed={view === "connectivity"}>Connectivity</Button>
        {view !== "operations" && <Button size="sm" variant="outline" className="ml-auto" onClick={() => void signOut()}>Sign out</Button>}
      </nav>
      {view === "editorial" && <div className="mx-auto max-w-6xl px-4"><EditorialPanel csrf={session.csrf} /></div>}
      {view === "connectivity" && <ConnectivityPanel />}
      {view === "operations" && <Suspense fallback={<p className="p-8" role="status">Loading operations…</p>}>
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
