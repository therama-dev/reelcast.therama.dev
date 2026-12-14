import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, Clock, Film, IndianRupee, Ticket, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cinemaIpMovieQuery, indiaBoxOfficeChartQuery } from "@/lib/queries";
import type { CinemaIpChartMovie } from "@/lib/movies.types";
import { cn } from "@/lib/utils";

const WINDOWS = [
  { days: 1, label: "Today (1D)" },
  { days: 7, label: "7 Days" },
  { days: 30, label: "30 Days" },
] as const;

function formatInr(amount: number): string {
  if (amount >= 1e7) return `₹${(amount / 1e7).toFixed(2)} Cr`;
  if (amount >= 1e5) return `₹${(amount / 1e5).toFixed(1)} L`;
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

function formatTickets(count: number): string {
  if (count >= 1e5) return `${(count / 1e5).toFixed(2)} L`;
  if (count >= 1e3) return `${(count / 1e3).toFixed(1)}K`;
  return count.toLocaleString("en-IN");
}

function formatShortDate(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const m = Number(parts[1]) - 1;
  return `${Number(parts[2])} ${months[m] ?? parts[1]}`;
}

function TitlePulsePanel({ movie }: { movie: CinemaIpChartMovie }) {
  const { data: detail } = useQuery(cinemaIpMovieQuery(movie.cpid));
  const maxDailyGross = Math.max(...movie.daily.map((d) => d.gross_revenue), 1);
  const leadCast = (detail?.credits ?? []).filter((c) => c.is_lead || c.role === "actor").slice(0, 4);

  return (
    <section
      aria-label="Selected Title Box Office Pulse"
      className="overflow-hidden rounded-xl border bg-card/80 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <BarChart3 className="size-4 text-primary" />
            <h3 className="font-display text-base font-bold tracking-tight sm:text-lg">
              {movie.title}
            </h3>
            {detail?.certification && (
              <Badge variant="outline" className="text-[11px]">
                {detail.certification}
              </Badge>
            )}
            {detail?.languages?.slice(0, 3).map((lang) => (
              <Badge key={lang} variant="secondary" className="text-[11px]">
                {lang}
              </Badge>
            ))}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {movie.release_date ? `Released ${formatShortDate(movie.release_date)}` : "In theatres"}
            {detail?.runtime_minutes ? ` · ${detail.runtime_minutes} min` : ""}
            {detail?.genres?.length ? ` · ${detail.genres.slice(0, 3).join(", ")}` : ""}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 border-b p-4 sm:grid-cols-4 sm:px-5">
        <div className="rounded-lg border bg-background/50 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            <IndianRupee className="size-3.5 text-primary" />
            Gross
          </div>
          <div className="mt-1 text-base font-bold tabular-nums sm:text-lg">
            {formatInr(movie.window.gross_revenue)}
          </div>
        </div>
        <div className="rounded-lg border bg-background/50 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            <IndianRupee className="size-3.5 text-emerald-500" />
            Net
          </div>
          <div className="mt-1 text-base font-bold tabular-nums sm:text-lg">
            {formatInr(movie.window.net_revenue)}
          </div>
        </div>
        <div className="rounded-lg border bg-background/50 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            <Ticket className="size-3.5 text-primary" />
            Tickets Sold
          </div>
          <div className="mt-1 text-base font-bold tabular-nums sm:text-lg">
            {formatTickets(movie.window.tickets_sold)}
          </div>
        </div>
        <div className="rounded-lg border bg-background/50 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            <Users className="size-3.5 text-primary" />
            Occupancy
          </div>
          <div className="mt-1 text-base font-bold tabular-nums sm:text-lg">
            {movie.window.occupancy_pct.toFixed(1)}%
            <span className="ml-1.5 text-xs font-normal text-muted-foreground">
              ({movie.window.theatres.toLocaleString("en-IN")} th.)
            </span>
          </div>
        </div>
      </div>

      {movie.daily.length > 0 && (
        <div className="p-4 sm:px-5">
          <div className="mb-3 flex items-center justify-between text-xs font-medium text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Clock className="size-3.5" />
              Daily Gross &amp; Occupancy Trend
            </span>
            <span>{movie.daily.length} day{movie.daily.length > 1 ? "s" : ""}</span>
          </div>
          <div className="space-y-2">
            {movie.daily.map((day) => {
              const widthPct = Math.max(4, Math.round((day.gross_revenue / maxDailyGross) * 100));
              return (
                <div key={day.date} className="grid grid-cols-[64px_1fr_84px_52px] items-center gap-2 text-xs">
                  <span className="tabular-nums text-muted-foreground">{formatShortDate(day.date)}</span>
                  <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <span className="text-right font-semibold tabular-nums">{formatInr(day.gross_revenue)}</span>
                  <span className="text-right tabular-nums text-muted-foreground">
                    {day.occupancy_pct.toFixed(0)}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {(detail?.synopsis || leadCast.length > 0) && (
        <div className="space-y-2 border-t bg-muted/20 px-4 py-3 text-xs sm:px-5">
          {leadCast.length > 0 && (
            <p className="text-muted-foreground">
              <span className="font-semibold text-foreground">Cast: </span>
              {leadCast.map((c) => c.name).join(" · ")}
            </p>
          )}
          {detail?.synopsis && (
            <p className="line-clamp-2 text-muted-foreground">{detail.synopsis}</p>
          )}
        </div>
      )}
    </section>
  );
}

export function IndiaBoxOfficeWidgets() {
  const [days, setDays] = useState<number>(7);
  const [selectedCpid, setSelectedCpid] = useState<number | null>(null);
  const { data, isLoading } = useQuery(indiaBoxOfficeChartQuery(days, 10));
  const chart = data?.data ?? null;
  const movies = chart?.movies ?? [];
  const activeMovie = movies.find((m) => m.cpid === selectedCpid) ?? movies[0] ?? null;

  return (
    <div className="space-y-6">
      <section
        aria-label="India Box Office Chart"
        className="overflow-hidden rounded-xl border bg-card/80 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <IndianRupee className="size-4 text-primary" />
              <h2 className="font-display text-base font-bold tracking-tight sm:text-lg">
                India Box Office Leaderboard
              </h2>
              {chart?.as_of && (
                <span className="hidden rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground sm:inline-block">
                  Through {formatShortDate(chart.as_of)}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Hourly Indian box office totals in INR via CinemaIP · Click any title for daily breakdown
            </p>
          </div>

          <div
            role="group"
            aria-label="India box office window"
            className="inline-flex items-center rounded-lg border bg-background/60 p-0.5"
          >
            {WINDOWS.map((w) => {
              const active = days === w.days;
              return (
                <button
                  key={w.days}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDays(w.days)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    active
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {w.label}
                </button>
              );
            })}
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-2 p-4 sm:p-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-9 animate-pulse rounded-md bg-muted/60" />
            ))}
          </div>
        ) : movies.length === 0 ? (
          <div className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-muted-foreground">
            <Film className="size-4" />
            <span>{data?.error ?? "India box office data is currently unavailable."}</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b bg-muted/30 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="w-12 px-4 py-2.5 sm:px-5">#</th>
                  <th className="px-3 py-2.5">Title</th>
                  <th className="px-3 py-2.5 text-right">Gross</th>
                  <th className="hidden px-3 py-2.5 text-right sm:table-cell">Net</th>
                  <th className="hidden px-3 py-2.5 text-right md:table-cell">Tickets</th>
                  <th className="px-4 py-2.5 text-right sm:px-5">Occupancy</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {movies.map((m) => {
                  const selected = activeMovie?.cpid === m.cpid;
                  return (
                    <tr
                      key={m.cpid}
                      onClick={() => setSelectedCpid(m.cpid)}
                      className={cn(
                        "cursor-pointer transition-colors hover:bg-muted/40",
                        selected && "bg-primary/10",
                      )}
                    >
                      <td className="px-4 py-2.5 font-semibold tabular-nums sm:px-5">
                        {m.rank}
                      </td>
                      <td className="px-3 py-2.5 font-medium">
                        <span className={cn("line-clamp-1", selected && "text-primary font-semibold")}>
                          {m.title}
                        </span>
                        <span className="block text-[11px] font-normal text-muted-foreground">
                          {m.window.theatres.toLocaleString("en-IN")} theatres · {m.window.shows.toLocaleString("en-IN")} shows
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                        {formatInr(m.window.gross_revenue)}
                      </td>
                      <td className="hidden px-3 py-2.5 text-right tabular-nums text-muted-foreground sm:table-cell">
                        {formatInr(m.window.net_revenue)}
                      </td>
                      <td className="hidden px-3 py-2.5 text-right tabular-nums text-muted-foreground md:table-cell">
                        {formatTickets(m.window.tickets_sold)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums sm:px-5">
                        <span className="font-medium">{m.window.occupancy_pct.toFixed(1)}%</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {activeMovie && <TitlePulsePanel movie={activeMovie} />}
    </div>
  );
}
