import { historyTime } from "../operations-types";
import { count, DataTable, formatBytes, formatDuration, Section } from "./shared";
import type { LiveReport } from "./types";

export function Server({ data }: { data: LiveReport }) {
  const { instance, live } = data;
  const settings: Array<[string, string]> = [
    ["Eviction policy", instance.evictionPolicy],
    ["Default API TTL", `${instance.defaultTtlSeconds} s`],
    ["Fragmentation ratio", String(instance.fragmentationRatio)],
    ["Clients", `${instance.connectedClients} of ${count.format(instance.maxClients)}`],
    ["Rejected connections", count.format(live.rejectedConnections)],
    [
      "AOF",
      instance.persistence.aofEnabled
        ? `On · ${formatBytes(instance.persistence.aofSizeBytes)}`
        : "Off",
    ],
    ["Last AOF write", instance.persistence.lastAofWrite ?? "n/a"],
    ["Last AOF rewrite", instance.persistence.lastAofRewrite ?? "n/a"],
    ["Last RDB save", instance.persistence.lastRdbSave ?? "n/a"],
    ...instance.databases.map((db): [string, string] => [
      db.db,
      `${count.format(db.keys)} keys · ${count.format(db.expires)} expiring`,
    ]),
  ];

  return (
    <div className="space-y-6">
      <Section title="Server and Persistence">
        <dl className="grid grid-cols-2 gap-2 text-xs md:grid-cols-4">
          {settings.map(([label, value]) => (
            <div key={label} className="rounded border p-2">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="mt-0.5 font-mono font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title="Slow Log" note="Newest first. Command arguments are removed.">
        <DataTable
          label="Slow log"
          columns={["Command", "Namespace", "Duration", "When"]}
          empty="No slow commands recorded."
          rows={live.slowlog.map((entry) => [
            entry.command,
            entry.namespace ?? "n/a",
            `${entry.durationMs.toFixed(1)} ms`,
            historyTime(entry.at),
          ])}
        />
      </Section>

      <Section
        title="Command Statistics"
        note={`Top commands since the last restart, ${formatDuration(instance.uptimeSeconds)} ago.`}
      >
        <DataTable
          label="Command statistics"
          columns={["Command", "Calls", "Average µs", "Failed or rejected"]}
          empty="No command statistics."
          rows={live.commandStats.map((s) => [
            s.command,
            count.format(s.calls),
            s.usecPerCall.toFixed(2),
            count.format(s.failedCalls),
          ])}
        />
      </Section>
    </div>
  );
}
