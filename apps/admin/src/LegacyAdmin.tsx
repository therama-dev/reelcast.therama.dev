import { lazy, Suspense, useState } from "react";
import { Button } from "@/components/ui/button";
import { AdminLink } from "./AdminLink";
import { useAdminSession } from "./AdminSession";

const ConnectivityPanel = lazy(() => import("./ConnectivityPanel").then((module) => ({ default: module.ConnectivityPanel })));
const EditorialPanel = lazy(() => import("./EditorialPanel").then((module) => ({ default: module.EditorialPanel })));
const StatusPage = lazy(() => import("./StatusPage").then((module) => ({ default: module.StatusPage })));

export function LegacyAdmin() {
  const { csrf, signOut } = useAdminSession();
  const [view, setView] = useState<"operations" | "editorial" | "connectivity">("operations");

  return (
    <>
      <nav aria-label="Reelcast Admin" className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 border-b px-4 py-3">
        <span className="mr-3 font-display font-semibold">Reelcast Admin</span>
        <Button size="sm" variant={view === "operations" ? "secondary" : "ghost"}
          onClick={() => setView("operations")} aria-pressed={view === "operations"}>Operations</Button>
        <Button size="sm" variant={view === "editorial" ? "secondary" : "ghost"}
          onClick={() => setView("editorial")} aria-pressed={view === "editorial"}>Reelcast originals</Button>
        <Button size="sm" variant={view === "connectivity" ? "secondary" : "ghost"}
          onClick={() => setView("connectivity")} aria-pressed={view === "connectivity"}>Connectivity</Button>
        <Button asChild size="sm" variant="outline" className="ml-auto"><AdminLink to="/v2">Try the new admin</AdminLink></Button>
        {view !== "operations" && <Button size="sm" variant="outline" onClick={() => void signOut()}>Sign out</Button>}
      </nav>
      <Suspense fallback={<p className="p-8" role="status">Loading {view}…</p>}>
        {view === "editorial" && <div className="mx-auto max-w-6xl px-4"><EditorialPanel csrf={csrf} /></div>}
        {view === "connectivity" && <ConnectivityPanel />}
        {view === "operations" && <StatusPage onSignOut={() => void signOut()} />}
      </Suspense>
    </>
  );
}
