import {
  count,
  DataTable,
  formatBytes,
  formatDuration,
  latencyText,
  percentText,
  Section,
} from "./shared";
import type { RedisInsightsData } from "./types";

export function Namespaces({ data }: { data: RedisInsightsData }) {
  const { keyspace } = data;
  return (
    <div className="space-y-6">
      <Section
        title="Cache Activity by Namespace"
        note="Rate, errors and duration for the selected window, measured by the app."
      >
        <DataTable
          label="Cache activity by namespace"
          columns={[
            "Namespace",
            "Operations",
            "Hit ratio",
            "Hits",
            "Misses",
            "Writes",
            "Errors",
            "Invalidated",
            "p50",
            "p99",
          ]}
          empty="No cache traffic recorded in this window."
          rows={data.namespaces.map((n) => [
            n.namespace,
            count.format(n.operations),
            n.hits + n.misses ? percentText(n.hitRatio) : "n/a",
            count.format(n.hits),
            count.format(n.misses),
            count.format(n.sets),
            count.format(n.errors),
            count.format(n.invalidated),
            latencyText(n.p50Ms),
            latencyText(n.p99Ms),
          ])}
        />
      </Section>

      {keyspace && (
        <Section
          title="Keys in Memory Now"
          note={`${keyspace.complete ? "All" : "A sample of"} ${count.format(keyspace.sampledKeys)} keys in the API database, refreshed at most every 5 minutes. Key names and values are never shown.`}
        >
          <DataTable
            label="Keys in memory by namespace"
            columns={[
              "Namespace",
              "Keys",
              "Memory",
              "Largest key",
              "Without TTL",
              "Average TTL left",
            ]}
            empty="Redis holds no keys."
            rows={keyspace.namespaces.map((n) => [
              n.namespace,
              count.format(n.keys),
              formatBytes(n.bytes),
              formatBytes(n.largestBytes),
              count.format(n.withoutTtl),
              n.avgTtlSeconds === null ? "n/a" : formatDuration(n.avgTtlSeconds),
            ])}
          />
        </Section>
      )}
    </div>
  );
}
