import { useId, type ReactNode } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

const number = new Intl.NumberFormat("en-IN");
const shortDay = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });

const plotConfig = {
  current: { label: "Current", color: "var(--chart-1)" },
  previous: { label: "Previous", color: "var(--chart-3)" },
} satisfies ChartConfig;

type Point = { day: string; previousDay: string | null; current: number | null; previous: number | null };

export function ReportTrend({ points, label, compare, children }: {
  points: Point[]; label: string; compare: boolean; children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={headingId} className="font-display text-lg font-semibold">Daily trend</h2>
        <label className="flex items-center gap-2 text-sm">Metric
          {children}
        </label>
      </div>
      <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="w-4 border-t-2 border-[var(--chart-1)]" />Current</span>
        {compare && <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="w-4 border-t-2 border-dashed border-[var(--chart-3)]" />Previous</span>}
      </div>
      <ChartContainer config={plotConfig} className="aspect-auto h-56 w-full" aria-label={label + " by day"}>
        <LineChart data={points} margin={{ left: 0, right: 12 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="day" tickFormatter={(day: string) => shortDay.format(new Date(day))} minTickGap={26} />
          <YAxis allowDecimals={false} width={46} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Line dataKey="current" stroke="var(--color-current)" strokeWidth={2} dot={points.length < 3} isAnimationActive={false} />
          {compare && <Line dataKey="previous" stroke="var(--color-previous)" strokeWidth={2} strokeDasharray="5 4" dot={points.length < 3} isAnimationActive={false} />}
        </LineChart>
      </ChartContainer>
      <details>
        <summary className="cursor-pointer text-sm text-primary">View daily totals</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b"><th className="py-1">Date</th><th>Current</th>{compare && <><th>Previous date</th><th>Previous</th></>}</tr></thead>
            <tbody>
              {points.map((row) => (
                <tr key={row.day} className="border-b">
                  <td className="py-1.5">{row.day}</td><td>{row.current === null ? "—" : number.format(row.current)}</td>
                  {row.previous !== null && <><td>{row.previousDay}</td><td>{number.format(row.previous)}</td></>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
