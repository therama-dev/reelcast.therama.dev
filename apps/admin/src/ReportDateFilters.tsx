import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { completeDays, formatReportRange, todayInIndia, type ReportPeriod, type ReportSearch } from "./report-period";

function DateFilters({ dates, onApply }: { dates: { from: string; to: string }; onApply: (from: string, to: string) => void }) {
  const [from, setFrom] = useState(dates.from);
  const [to, setTo] = useState(dates.to);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onApply(from, to);
  }
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <label className="grid gap-1 text-sm">Start date
        <Input required type="date" max={to || todayInIndia()} value={from} onChange={(event) => setFrom(event.target.value)} />
      </label>
      <label className="grid gap-1 text-sm">End date
        <Input required type="date" min={from} max={todayInIndia()} value={to} onChange={(event) => setTo(event.target.value)} />
      </label>
      <Button type="submit">Apply dates</Button>
    </form>
  );
}

export function ReportDateFilters({ search, onChange, history = false }: {
  search: ReportSearch; onChange: (period: ReportSearch) => void; history?: boolean;
}) {
  const presetDates = (days: number) => history ? { from: completeDays(days - 1).from, to: todayInIndia() } : completeDays(days);
  const dates = search.from && search.to ? { from: search.from, to: search.to } : presetDates(30);
  const compare = search.compare !== "off";
  return (
    <section aria-label={history ? "History date filters" : "Analytics date filters"} className="flex flex-wrap items-end justify-between gap-4 rounded-xl border bg-card p-4">
      <DateFilters key={dates.from + dates.to} dates={dates} onApply={(from, to) => onChange({ ...search, from, to })} />
      <div className="flex flex-wrap items-center gap-2">
        {[7, 30, 90].map((days) => {
          const preset = presetDates(days);
          return (
            <Button key={days} size="sm" variant="outline"
              aria-pressed={preset.from === dates.from && preset.to === dates.to}
              onClick={() => onChange({ ...search, ...preset })}>
              Last {days} days
            </Button>
          );
        })}
        {!history && <label className="inline-flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={compare} className="accent-primary" onChange={(event) => {
            const next: ReportSearch = { ...search, ...dates };
            if (event.target.checked) delete next.compare;
            else next.compare = "off";
            onChange(next);
          }} />
          Compare previous period
        </label>}
      </div>
    </section>
  );
}

export function ReportPeriodLabel({ current, previous, partial }: {
  current: ReportPeriod; previous: ReportPeriod | null; partial: boolean;
}) {
  return (
    <p>
      <strong className="text-foreground">{formatReportRange(current.from, current.to)}</strong> IST
      {previous && <> · Previous {formatReportRange(previous.from, previous.to)} IST</>}
      {partial && <> · Today is partial{previous ? ". The previous period ends at the same local time." : ""}</>}
    </p>
  );
}
