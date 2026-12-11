import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AdminLink } from "./AdminLink";
import { useAdminSession } from "./AdminSession";
import { historyTime } from "./operations-types";
import { api } from "./queries";

const targets = {
  all: "All paths",
  admin: "Admin access",
  ingest: "Ingest and data services",
  huginn: "Huginn and article intake",
  public: "Public delivery",
};

const evidenceStates = {
  healthy: "Healthy",
  reachable: "Reachable",
  down: "Failed",
  degraded: "Degraded",
  stale: "Stale",
  checking: "Checking",
  disabled: "Disabled",
  unverified: "Unverified",
};

const providers = { ollama: "Ollama", gemini: "Gemini", claude: "Claude" };
const specialties = { connectivity: "Connectivity", ingest: "Ingest & Catalog", publishing: "Publishing" };

const specialistStates = {
  completed: "Finding available",
  not_needed: "No lead in the available evidence",
  not_configured: "Provider unconfigured",
  cooldown: "Provider on cooldown",
  rate_limited: "Provider rate limited the request",
  unavailable: "Provider request unavailable",
  invalid_response: "Provider returned an unusable finding",
};

type Provider = keyof typeof providers;
type Specialty = keyof typeof specialties;
type Specialist = {
  id: Specialty;
  status: keyof typeof specialistStates;
  leadId: string | null;
  evidenceIds: string[];
};

type Target = keyof typeof targets;
type Evidence = {
  id: string;
  label: string;
  group: Specialty;
  status: keyof typeof evidenceStates;
  observation: string;
  checkedAt: string | null;
  lastSuccessAt: string | null;
  latencyMs: number | null;
};
type Report = {
  id: string;
  target: Target;
  checkedAt: string;
  status: "affected" | "unverified" | "healthy";
  leadId: string | null;
  evidenceIds: string[];
  evidence: Evidence[];
  provider: Provider;
  window: { from: string; to: string };
  specialists: Specialist[];
  comparison: {
    status: "agreement" | "different_leads" | "insufficient";
    completed: number;
    leads: { evidenceId: string; specialists: Specialty[] }[];
    sharedEvidenceIds: string[];
  };
  model: { name: string | null };
  nextStep: { label: string; command: string; recoveryCommand: string | null; verifyCommand: string | null } | null;
};

function Command({ label, command }: { label: string; command: string }) {
  const [copyStatus, setCopyStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setCopyStatus("Command copied");
    } catch {
      setCopyStatus("Select the command to copy it manually");
    }
  }
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{label}</h3>
        <Button type="button" size="sm" variant="outline" onClick={() => void copy()} aria-label={`Copy command for ${label}`}>Copy</Button>
      </div>
      <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs sm:text-sm"><code>{command}</code></pre>
      <p role="status" className={copyStatus ? "text-xs text-muted-foreground" : "sr-only"}>{copyStatus}</p>
    </div>
  );
}

function EvidenceReference({ id, evidence }: { id: string; evidence: Map<string, Evidence> }) {
  const row = evidence.get(id);
  return row ? <a href={`#incident-evidence-${id}`} className="text-primary underline underline-offset-4">{row.label}</a> : null;
}

function SpecialistComparison({ report, evidence }: { report: Report; evidence: Map<string, Evidence> }) {
  const comparison = report.comparison;
  const summary = comparison.status === "agreement" ? "Specialists agree on the lead"
    : comparison.status === "different_leads" ? "Specialists identified different leads"
    : "Too few findings to compare";
  return (
    <section className="space-y-4 rounded-xl border bg-card p-5" aria-labelledby="specialist-comparison">
      <div className="space-y-1">
        <h2 id="specialist-comparison" className="font-display text-xl font-semibold">Specialist comparison</h2>
        <p className="text-sm font-medium">{summary}</p>
        <p className="text-sm text-muted-foreground">
          {comparison.completed} of {report.specialists.length} specialists returned findings · {providers[report.provider]}
          {report.model.name && ` · ${report.model.name}`}
        </p>
        {comparison.status === "different_leads" && (
          <p className="text-sm text-muted-foreground">Review each lead alongside its evidence. Several issues can be present at once.</p>
        )}
      </div>
      {comparison.leads.length > 0 && (
        <ul className="space-y-1 text-sm" aria-label="Leads by specialist">
          {comparison.leads.map((group) => (
            <li key={group.evidenceId}>
              <EvidenceReference id={group.evidenceId} evidence={evidence} />
              <span className="text-muted-foreground"> · {group.specialists.map((id) => specialties[id]).join(", ")}</span>
            </li>
          ))}
        </ul>
      )}
      {comparison.sharedEvidenceIds.length > 0 && (
        <div className="space-y-1 text-sm">
          <h3 className="font-medium">Evidence cited by multiple specialists</h3>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {comparison.sharedEvidenceIds.map((id) => <li key={id}><EvidenceReference id={id} evidence={evidence} /></li>)}
          </ul>
        </div>
      )}
      <div className="grid gap-3 lg:grid-cols-3">
        {report.specialists.map((specialist) => (
          <article className="space-y-2 rounded-lg border p-3 text-sm" key={specialist.id}>
            <h3 className="font-medium">{specialties[specialist.id]}</h3>
            <p className="text-muted-foreground">{specialistStates[specialist.status]}</p>
            {specialist.leadId && <p><EvidenceReference id={specialist.leadId} evidence={evidence} /></p>}
            {specialist.evidenceIds.length > 1 && (
              <ul aria-label="Supporting evidence" className="space-y-1">
                {specialist.evidenceIds.filter((id) => id !== specialist.leadId).map((id) => (
                  <li key={id}><EvidenceReference id={id} evidence={evidence} /></li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

function ReportDetails({ report }: { report: Report }) {
  const lead = report.evidence.find((row) => row.id === report.leadId);
  const byId = new Map(report.evidence.map((row) => [row.id, row]));
  const ordered = [
    ...report.evidenceIds.flatMap((id) => byId.get(id) ?? []),
    ...report.evidence.filter((row) => !report.evidenceIds.includes(row.id)),
  ];

  return (
    <>
      <section className="space-y-2 rounded-xl border bg-card p-5" aria-label="Connectivity finding">
        <p className="text-sm font-medium text-muted-foreground">
          {report.status === "affected" ? "Connectivity affected" : report.status === "unverified" ? "Verification incomplete" : "Checks healthy"}
        </p>
        <h2 className="font-display text-xl font-semibold">{lead ? lead.label : "No failing checks in this report"}</h2>
        {lead && <p className="text-sm">{lead.observation}</p>}
        <p className="break-words text-xs text-muted-foreground">
          Connectivity checked {historyTime(report.checkedAt)} IST · Report {report.id}
        </p>
        <p className="text-xs text-muted-foreground">
          Operations window {historyTime(report.window.from)} to {historyTime(report.window.to)} IST
        </p>
      </section>
      <SpecialistComparison report={report} evidence={byId} />
      {report.nextStep && (
        <section className="space-y-3 rounded-xl border bg-card p-5">
          <h2 className="font-display text-xl font-semibold">Next step on the Docker host</h2>
          <Command label={report.nextStep.label} command={report.nextStep.command} />
          {report.nextStep.recoveryCommand && <Command label="Restart if the preview confirms the service" command={report.nextStep.recoveryCommand} />}
          {report.nextStep.verifyCommand && <Command label="Verify recovery" command={report.nextStep.verifyCommand} />}
        </section>
      )}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-semibold">Evidence</h2>
          <nav aria-label="Evidence detail" className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-primary [&_a]:underline [&_a]:underline-offset-4">
            <AdminLink to="/v2/system/connectivity">Connectivity map</AdminLink>
            <AdminLink to="/v2/operations">Run history</AdminLink>
            <AdminLink to="/v2/operations" search={{ view: "deliveries" }}>Delivery history</AdminLink>
          </nav>
        </div>
        <ul className="divide-y rounded-xl border bg-card">
          {ordered.map((row) => (
            <li id={`incident-evidence-${row.id}`} key={row.id} className="scroll-mt-20 space-y-1 p-4 target:bg-muted/60">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <div>
                  <h3 className="text-sm font-medium">{row.label}</h3>
                  <p className="text-xs text-muted-foreground">{specialties[row.group]}</p>
                </div>
                <span className={row.status === "down" ? "text-sm font-medium text-destructive" : "text-sm text-muted-foreground"}>
                  {evidenceStates[row.status]}
                </span>
              </div>
              <p className="text-sm">{row.observation}</p>
              <p className="text-xs text-muted-foreground">
                {row.checkedAt ? `Checked ${historyTime(row.checkedAt)} IST` : "Check time unavailable"}
                {row.lastSuccessAt && ` · Last success ${historyTime(row.lastSuccessAt)} IST`}
                {row.latencyMs !== null && ` · ${row.latencyMs} ms`}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export function Incidents() {
  const { csrf } = useAdminSession();
  const [target, setTarget] = useState<Target>("all");
  const [provider, setProvider] = useState<Provider>("ollama");
  const providerOptions = useQuery({
    queryKey: ["admin", "incident-providers"],
    queryFn: ({ signal }) => api<{ data: { id: Provider; configured: boolean }[] }>("v2/operations/incidents/providers", { signal }),
    staleTime: 60_000,
    retry: false,
  });
  const investigation = useMutation({
    mutationFn: (input: { target: Target; provider: Provider }) => api<{ data: Report }>("v2/operations/incidents/connectivity", {
      method: "POST",
      headers: { "content-type": "application/json", "x-csrf-token": csrf },
      body: JSON.stringify(input),
    }),
  });
  const report = investigation.data?.data;
  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-7 sm:px-6">
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">Incidents</h1>
        <p className="text-sm text-muted-foreground">Compare findings from Connectivity, Ingest &amp; Catalog, and Publishing. Run recovery commands from the Docker host.</p>
      </header>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); investigation.mutate({ target, provider }); }}>
        <label className="grid gap-1 text-sm">
          Connectivity path
          <select className="h-9 rounded-md border bg-background px-2" value={target} disabled={investigation.isPending}
            onChange={(event) => { setTarget(event.target.value as Target); investigation.reset(); }}>
            {Object.entries(targets).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          AI provider
          <select className="h-9 rounded-md border bg-background px-2" value={provider} disabled={investigation.isPending}
            onChange={(event) => { setProvider(event.target.value as Provider); investigation.reset(); }}>
            {Object.entries(providers).map(([id, label]) => (
              <option key={id} value={id}>
                {label}{providerOptions.data?.data.find((option) => option.id === id)?.configured === false ? " (unconfigured)" : ""}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" disabled={investigation.isPending}>Run investigation</Button>
      </form>
      {provider !== "ollama" && (
        <p className="text-sm text-muted-foreground">This sends sanitized probe observations and aggregate counts to {providers[provider]}.</p>
      )}
      {investigation.isPending && <p role="status" className="text-sm text-muted-foreground">Collecting evidence and running specialists in parallel…</p>}
      {investigation.isError && <p role="alert" className="text-sm text-destructive">{investigation.error.message}</p>}
      {report && <ReportDetails key={report.id} report={report} />}
    </main>
  );
}
