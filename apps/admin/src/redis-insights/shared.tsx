import { AlertTriangle, CheckCircle2, CircleDashed, ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { CheckStatus } from "./types";

export const count = new Intl.NumberFormat("en-IN");

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

export function formatDuration(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return m > 0 ? `${m}m` : `${Math.floor(seconds)}s`;
}

export const percentText = (value: number | null) => (value === null ? "No data" : `${value}%`);
export const latencyText = (value: number | null) => (value === null ? "No data" : `≤ ${value} ms`);

const BADGES = {
  healthy: {
    label: "Healthy",
    icon: CheckCircle2,
    style: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  },
  warning: {
    label: "Warning",
    icon: AlertTriangle,
    style: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  },
  critical: { label: "Critical", icon: ShieldAlert, style: "bg-destructive/15 text-destructive" },
  unknown: { label: "No data", icon: CircleDashed, style: "bg-muted text-muted-foreground" },
} as const;

export function StatusBadge({ status }: { status: CheckStatus }) {
  const { label, icon: Icon, style } = BADGES[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${style}`}
    >
      <Icon aria-hidden="true" className="size-3" /> {label}
    </span>
  );
}

export function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 space-y-3 rounded-xl border bg-card p-4">
      <div>
        <h2 className="font-display text-base font-semibold">{title}</h2>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      {children}
    </section>
  );
}

export function DataTable({
  label,
  columns,
  rows,
  empty,
}: {
  label: string;
  columns: string[];
  rows: ReactNode[][];
  empty: string;
}) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full min-w-[36rem] text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
        <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j} className={j === 0 ? "font-mono text-xs font-medium" : ""}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
