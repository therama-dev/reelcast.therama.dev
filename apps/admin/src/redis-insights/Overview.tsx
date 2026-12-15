import { Activity, Gauge, MemoryStick, Zap } from "lucide-react";
import { count, formatBytes, latencyText, percentText, Section, StatusBadge } from "./shared";
import type { LiveReport } from "./types";

export function Overview({ data }: { data: LiveReport }) {
  const { instance, live, health } = data;
  const cards = [
    {
      label: "API Cache Hit Ratio",
      icon: Zap,
      value: percentText(live.apiHitRatio),
      note: `Whole server: ${percentText(live.serverHitRatio)} · Target ≥ 80%`,
    },
    {
      label: "Memory",
      icon: MemoryStick,
      value: formatBytes(instance.usedMemory),
      note: `Limit ${instance.maxMemory ? formatBytes(instance.maxMemory) : "none"} · Peak ${formatBytes(instance.peakMemory)}`,
    },
    {
      label: "Traffic",
      icon: Activity,
      value: `${count.format(instance.opsPerSec)} ops/s`,
      note: `${instance.connectedClients} clients · ${instance.blockedClients} blocked`,
    },
    {
      label: "Latency (p99)",
      icon: Gauge,
      value: latencyText(live.p99Ms),
      note: `Evicted ${count.format(live.evictedKeys)} · Expired ${count.format(live.expiredKeys)} since restart`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ label, icon: Icon, value, note }) => (
          <div key={label} className="rounded-xl border bg-card p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Icon aria-hidden="true" className="size-3.5" /> {label}
            </div>
            <p className="mt-2 font-display text-2xl font-bold">{value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{note}</p>
          </div>
        ))}
      </div>

      <Section
        title="Automated Health Checks"
        note="Golden signals and utilisation checks. Checks without enough data do not affect the score."
      >
        <div className="grid gap-3 md:grid-cols-2">
          {health.checks.map((c) => (
            <div key={c.id} className="rounded-lg border bg-background/60 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">{c.label}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Current: <span className="font-medium text-foreground">{c.value}</span> ·
                    Target: {c.target}
                  </p>
                </div>
                <StatusBadge status={c.status} />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{c.detail}</p>
              {c.recommendation && (
                <p className="mt-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                  Action: {c.recommendation}
                </p>
              )}
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
