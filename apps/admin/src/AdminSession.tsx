import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "./queries";

type Session = { authenticated: true; csrf: string };

const AdminSessionContext = createContext<{ csrf: string; signOut: () => Promise<void> } | null>(null);

export function useAdminSession() {
  const session = useContext(AdminSessionContext);
  if (!session) throw new Error("An admin session is required");
  return session;
}

export function AdminSession({ children }: { children: ReactNode }) {
  const cache = useQueryClient();
  const [session, setSession] = useState<Session | null>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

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
  }, [cache]);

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
    <AdminSessionContext.Provider value={{ csrf: session.csrf, signOut }}>
      {error && <p role="alert" className="p-4 text-destructive">{error}</p>}
      {children}
    </AdminSessionContext.Provider>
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
