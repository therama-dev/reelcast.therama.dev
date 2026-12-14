import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Film, Star, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { indiaMovieModalQuery } from "@/lib/queries";
import type { IndiaModalDailyRow } from "@/lib/movies.types";
import { cn } from "@/lib/utils";

type ChartMetric = "gross" | "tickets" | "occupancy" | "shows";

const METRIC_TABS: { id: ChartMetric; label: string }[] = [
  { id: "gross", label: "Gross" },
  { id: "tickets", label: "Tickets" },
  { id: "occupancy", label: "Seats filled" },
  { id: "shows", label: "Shows" },
];

export function formatInrCr(amount: number): string {
  if (amount >= 1e7) return `₹${(amount / 1e7).toFixed(2)} cr`;
  if (amount >= 1e5) return `₹${(amount / 1e5).toFixed(1)} L`;
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

function formatTicketsShort(count: number): string {
  if (count >= 1e5) return `${(count / 1e5).toFixed(1)} L`;
  if (count >= 1e3) return `${(count / 1e3).toFixed(1)} K`;
  return count.toLocaleString("en-IN");
}

function formatDayDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(d);
}

function formatShortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(d);
}

function metricValue(day: IndiaModalDailyRow, metric: ChartMetric): number {
  if (metric === "gross") return day.gross;
  if (metric === "tickets") return day.tickets;
  if (metric === "occupancy") return day.occupancyPct;
  return day.shows;
}

export function IndiaMovieModal({
  cpid,
  onClose,
}: {
  cpid: number | null;
  onClose: () => void;
}) {
  const { data: movie, isLoading } = useQuery(indiaMovieModalQuery(cpid));
  const [metric, setMetric] = useState<ChartMetric>("gross");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [showAllDays, setShowAllDays] = useState(false);

  const daily = movie?.daily ?? [];
  const activeDay =
    hoveredIdx != null && daily[hoveredIdx]
      ? daily[hoveredIdx]!
      : daily[daily.length - 1] ?? null;
  const maxMetric = Math.max(...daily.map((d) => metricValue(d, metric)), 1);
  const maxWeekGross = Math.max(...(movie?.weeks ?? []).map((w) => w.gross), 1);
  const reversedDays = [...daily].reverse();
  const visibleDays = showAllDays ? reversedDays : reversedDays.slice(0, 10);
  const leadCast = (movie?.credits ?? []).filter((c) => c.is_lead || c.role === "actor").slice(0, 6);

  // Rough USD -> INR conversion only when TMDB provides a non-zero budget
  const estBudgetInr = movie?.budgetUsd ? movie.budgetUsd * 85 : null;
  const budgetPct =
    estBudgetInr && movie ? Math.min(100, Math.round((movie.totalGross / estBudgetInr) * 100)) : null;

  return (
    <Dialog open={cpid !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto border bg-background p-0 sm:rounded-2xl">
        <DialogTitle className="sr-only">{movie?.title ?? "Box Office Details"}</DialogTitle>

        {isLoading || !movie ? (
          <div className="space-y-4 p-6">
            <div className="h-44 animate-pulse rounded-xl bg-muted/60" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-20 animate-pulse rounded-lg bg-muted/60" />
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-6 pb-6">
            {/* Hero Banner */}
            <div className="relative overflow-hidden border-b bg-card">
              {movie.backdropUrl && (
                <img
                  src={movie.backdropUrl}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover opacity-30"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-background via-background/80 to-background/30" />

              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="absolute top-3 right-3 z-10 inline-flex size-8 items-center justify-center rounded-full border bg-background/80 text-foreground backdrop-blur-xs hover:bg-background"
              >
                <X className="size-4" />
              </button>

              <div className="relative flex flex-col gap-4 p-5 pt-10 sm:flex-row sm:items-end sm:justify-between sm:p-6">
                <div className="flex items-end gap-4">
                  <div className="h-28 w-20 shrink-0 overflow-hidden rounded-lg border bg-muted shadow-md sm:h-32 sm:w-22">
                    {movie.posterUrl ? (
                      <img
                        src={movie.posterUrl}
                        alt={movie.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <Film className="size-6" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 space-y-2">
                    <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                      {movie.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {movie.dayNumber && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border bg-background/70 px-2.5 py-0.5 font-medium">
                          <span className="size-1.5 rounded-full bg-emerald-500" />
                          In cinemas · Day {movie.dayNumber}
                        </span>
                      )}
                      {movie.currentRank && (
                        <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 font-semibold text-amber-400">
                          #{movie.currentRank} this week
                        </span>
                      )}
                      {movie.languages[0] && (
                        <span className="rounded-full border bg-background/70 px-2.5 py-0.5 text-muted-foreground">
                          {movie.languages[0]}
                        </span>
                      )}
                      {movie.releaseDate && (
                        <span className="rounded-full border bg-background/70 px-2.5 py-0.5 text-muted-foreground">
                          Released {formatShortDate(movie.releaseDate)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <div className="text-xs text-muted-foreground">India gross so far</div>
                  <div className="font-display text-3xl font-bold tabular-nums sm:text-4xl">
                    {(movie.totalGross / 1e7).toFixed(2)}{" "}
                    <span className="text-base font-medium text-muted-foreground">cr</span>
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    Net {formatInrCr(movie.totalNet)} · {Math.round(movie.netCoveragePct)}% of shows report net
                  </div>
                  {movie.latestDayGross != null && movie.latestDayDate && (
                    <div className="mt-1 flex items-center gap-1.5 text-xs sm:justify-end">
                      <span className="text-muted-foreground">
                        {formatInrCr(movie.latestDayGross)} on {formatDayDate(movie.latestDayDate)}
                      </span>
                      {movie.latestDayChangePct != null && (
                        <span
                          className={cn(
                            "inline-flex items-center font-semibold tabular-nums",
                            movie.latestDayChangePct >= 0 ? "text-emerald-500" : "text-rose-500",
                          )}
                        >
                          {movie.latestDayChangePct >= 0 ? (
                            <ArrowUp className="size-3" />
                          ) : (
                            <ArrowDown className="size-3" />
                          )}
                          {Math.abs(movie.latestDayChangePct)}%
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 gap-3 px-5 sm:grid-cols-4 sm:px-6">
              <div className="rounded-xl border bg-card/60 p-3.5">
                <div className="text-xs text-muted-foreground">Opening day</div>
                <div className="mt-1 text-lg font-bold tabular-nums">
                  {movie.openingDay ? formatInrCr(movie.openingDay.gross) : "—"}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {movie.openingDay ? formatDayDate(movie.openingDay.date) : "Outside tracked window"}
                </div>
              </div>

              <div className="rounded-xl border bg-card/60 p-3.5">
                <div className="text-xs text-muted-foreground">Opening weekend</div>
                <div className="mt-1 text-lg font-bold tabular-nums">
                  {movie.openingWeekend ? formatInrCr(movie.openingWeekend.gross) : "—"}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {movie.openingWeekend ? "Release day to Sunday" : "Outside tracked window"}
                </div>
              </div>

              <div className="rounded-xl border bg-card/60 p-3.5">
                <div className="text-xs text-muted-foreground">Tickets sold</div>
                <div className="mt-1 text-lg font-bold tabular-nums">
                  {formatTicketsShort(movie.totalTickets)}
                </div>
                <div className="text-[11px] text-muted-foreground tabular-nums">
                  {movie.totalTickets.toLocaleString("en-IN")}
                </div>
              </div>

              <div className="rounded-xl border bg-card/60 p-3.5">
                <div className="text-xs text-muted-foreground">Avg ticket</div>
                <div className="mt-1 text-lg font-bold tabular-nums">
                  {movie.avgTicket ? `₹${movie.avgTicket}` : "—"}
                </div>
                <div className="text-[11px] text-muted-foreground">gross per ticket</div>
              </div>

              <div className="rounded-xl border bg-card/60 p-3.5">
                <div className="text-xs text-muted-foreground">Shows</div>
                <div className="mt-1 text-lg font-bold tabular-nums">
                  {movie.totalShows.toLocaleString("en-IN")}
                </div>
                <div className="text-[11px] text-muted-foreground tabular-nums">
                  {movie.avgShowsPerDay.toLocaleString("en-IN")} a day on average
                </div>
              </div>

              <div className="rounded-xl border bg-card/60 p-3.5">
                <div className="text-xs text-muted-foreground">Seats filled</div>
                <div className="mt-1 text-lg font-bold tabular-nums">
                  {movie.seatsFilledPct.toFixed(1)}%
                </div>
                <div className="text-[11px] text-muted-foreground tabular-nums">
                  of {formatTicketsShort(movie.totalSeats)} seats
                </div>
              </div>

              {estBudgetInr && budgetPct != null && (
                <div className="col-span-2 rounded-xl border bg-card/60 p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      Budget (est.) <strong className="text-foreground">{formatInrCr(estBudgetInr)}</strong>
                    </span>
                    <span className="font-semibold text-amber-400">{budgetPct}% of budget</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{ width: `${budgetPct}%` }}
                    />
                  </div>
                  <div className="mt-1.5 text-[11px] text-muted-foreground">
                    India gross so far against estimated TMDB budget
                  </div>
                </div>
              )}
            </div>

            {/* Day by day Bar Chart */}
            {daily.length > 0 && (
              <div className="space-y-3 px-5 sm:px-6">
                <div>
                  <h3 className="font-display text-lg font-bold">Day by day</h3>
                  <p className="text-xs text-muted-foreground">
                    Point at a bar to inspect it. Weekend days are in orange.
                  </p>
                </div>

                <div className="rounded-xl border bg-card/60 p-4">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="inline-flex size-6 items-center justify-center rounded-full bg-amber-500/20 text-amber-400">
                        <Star className="size-3.5" />
                      </span>
                      {movie.bestDay ? (
                        <span>
                          Best day: <strong>{formatInrCr(movie.bestDay.gross)}</strong> on{" "}
                          {movie.bestDay.dayNumber ? `Day ${movie.bestDay.dayNumber}, ` : ""}
                          {formatDayDate(movie.bestDay.date)}
                        </span>
                      ) : (
                        <span>Daily performance</span>
                      )}
                    </div>

                    <div className="inline-flex rounded-full border bg-background/70 p-0.5">
                      {METRIC_TABS.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setMetric(t.id)}
                          className={cn(
                            "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                            metric === t.id
                              ? "bg-primary text-primary-foreground"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex h-36 items-end gap-1.5">
                    {daily.map((d, idx) => {
                      const val = metricValue(d, metric);
                      const heightPct = Math.max(8, Math.round((val / maxMetric) * 100));
                      const isActive = activeDay?.date === d.date;
                      return (
                        <button
                          key={d.date}
                          type="button"
                          onMouseEnter={() => setHoveredIdx(idx)}
                          onFocus={() => setHoveredIdx(idx)}
                          className="group flex h-full flex-1 flex-col justify-end focus:outline-hidden"
                          aria-label={`${formatDayDate(d.date)}: ${formatInrCr(d.gross)}`}
                        >
                          <div
                            className={cn(
                              "w-full rounded-t-md transition-all",
                              d.isWeekend
                                ? isActive
                                  ? "bg-amber-400"
                                  : "bg-amber-600/80 group-hover:bg-amber-500"
                                : isActive
                                  ? "bg-foreground/70"
                                  : "bg-muted-foreground/35 group-hover:bg-muted-foreground/55",
                            )}
                            style={{ height: `${heightPct}%` }}
                          />
                        </button>
                      );
                    })}
                  </div>

                  {activeDay && (
                    <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border bg-background/60 px-3 py-2 text-xs sm:grid-cols-4">
                      <div>
                        <span className="block text-[11px] text-muted-foreground">
                          {activeDay.dayNumber ? `Day ${activeDay.dayNumber}` : "Day"}
                        </span>
                        <span className="font-semibold">{formatDayDate(activeDay.date)}</span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-muted-foreground">Gross</span>
                        <span className="font-semibold tabular-nums">{formatInrCr(activeDay.gross)}</span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-muted-foreground">Tickets · full</span>
                        <span className="font-semibold tabular-nums">
                          {formatTicketsShort(activeDay.tickets)} · {Math.round(activeDay.occupancyPct)}%
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-muted-foreground">Shows · vs day before</span>
                        <span className="font-semibold tabular-nums">
                          {activeDay.shows.toLocaleString("en-IN")}
                          {activeDay.changePct != null && (
                            <span
                              className={cn(
                                "ml-1",
                                activeDay.changePct >= 0 ? "text-emerald-500" : "text-rose-500",
                              )}
                            >
                              {activeDay.changePct >= 0 ? "▲" : "▼"} {Math.abs(activeDay.changePct)}%
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Week by week + Cast & Details */}
            <div className="grid grid-cols-1 gap-4 px-5 md:grid-cols-2 sm:px-6">
              {movie.weeks.length > 0 && (
                <div className="rounded-xl border bg-card/60 p-4">
                  <h3 className="font-display text-base font-bold">Week by week</h3>
                  <p className="mb-3 text-xs text-muted-foreground">
                    Seven-day weeks from release day.
                  </p>
                  <div className="space-y-3">
                    {movie.weeks.map((w) => {
                      const pct = Math.max(4, Math.round((w.gross / maxWeekGross) * 100));
                      return (
                        <div key={w.weekNumber} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span>
                              <strong>Week {w.weekNumber}</strong>{" "}
                              <span className="text-muted-foreground">
                                {formatShortDate(w.startDate)}–{formatShortDate(w.endDate)}
                                {w.daysCount < 7 ? ` · ${w.daysCount}d` : ""}
                              </span>
                            </span>
                            <span className="font-semibold tabular-nums">{formatInrCr(w.gross)}</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full rounded-full bg-amber-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="rounded-xl border bg-card/60 p-4">
                <h3 className="font-display text-base font-bold">Film details &amp; cast</h3>
                <p className="mb-3 text-xs text-muted-foreground">
                  {[
                    movie.certification,
                    movie.runtimeMinutes ? `${movie.runtimeMinutes} min` : null,
                    movie.genres.slice(0, 3).join(", "),
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Metadata via CinemaIP"}
                </p>
                {leadCast.length > 0 && (
                  <p className="mb-2 text-xs text-muted-foreground">
                    <strong className="text-foreground">Cast: </strong>
                    {leadCast.map((c) => c.name).join(" · ")}
                  </p>
                )}
                {movie.synopsis && (
                  <p className="line-clamp-4 text-xs leading-relaxed text-muted-foreground">
                    {movie.synopsis}
                  </p>
                )}
              </div>
            </div>

            {/* Every day table */}
            {daily.length > 0 && (
              <div className="space-y-2 px-5 sm:px-6">
                <div>
                  <h3 className="font-display text-lg font-bold">Every day</h3>
                  <p className="text-xs text-muted-foreground">
                    {daily.length} days tracked, newest first.
                  </p>
                </div>

                <div className="overflow-hidden rounded-xl border bg-card/60">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b bg-muted/30 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          <th className="px-3 py-2.5">Day</th>
                          <th className="px-3 py-2.5 text-right">Gross</th>
                          <th className="px-3 py-2.5 text-right">Net</th>
                          <th className="px-3 py-2.5 text-right">Change</th>
                          <th className="hidden px-3 py-2.5 text-right sm:table-cell">Tickets</th>
                          <th className="hidden px-3 py-2.5 text-right sm:table-cell">Full</th>
                          <th className="hidden px-3 py-2.5 text-right md:table-cell">Shows</th>
                          <th className="px-3 py-2.5 text-right">Avg ticket</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {visibleDays.map((d) => (
                          <tr key={d.date} className="hover:bg-muted/30">
                            <td className="px-3 py-2 whitespace-nowrap">
                              <span className={cn("font-semibold", d.isWeekend && "text-amber-400")}>
                                {d.dayNumber ? `Day ${d.dayNumber}` : "—"}
                              </span>{" "}
                              <span className="text-muted-foreground">{formatDayDate(d.date)}</span>
                            </td>
                            <td className="px-3 py-2 text-right font-semibold tabular-nums">
                              {formatInrCr(d.gross)}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                              {formatInrCr(d.net)}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {d.changePct == null ? (
                                <span className="text-muted-foreground">—</span>
                              ) : (
                                <span
                                  className={cn(
                                    "font-medium",
                                    d.changePct >= 0 ? "text-emerald-500" : "text-rose-500",
                                  )}
                                >
                                  {d.changePct >= 0 ? "▲" : "▼"} {Math.abs(d.changePct)}%
                                </span>
                              )}
                            </td>
                            <td className="hidden px-3 py-2 text-right tabular-nums sm:table-cell">
                              {formatTicketsShort(d.tickets)}
                            </td>
                            <td className="hidden px-3 py-2 text-right tabular-nums sm:table-cell">
                              {Math.round(d.occupancyPct)}%
                            </td>
                            <td className="hidden px-3 py-2 text-right tabular-nums text-muted-foreground md:table-cell">
                              {d.shows.toLocaleString("en-IN")}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {d.avgTicket ? `₹${d.avgTicket}` : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {reversedDays.length > 10 && (
                    <button
                      type="button"
                      onClick={() => setShowAllDays((v) => !v)}
                      className="w-full border-t bg-muted/20 py-2.5 text-center text-xs font-medium text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                    >
                      {showAllDays ? "Show fewer days" : `Show all ${reversedDays.length} days`}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
