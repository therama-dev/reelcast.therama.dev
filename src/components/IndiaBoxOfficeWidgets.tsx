import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Film, IndianRupee } from "lucide-react";
import { IndiaMovieModal, formatInrCr } from "@/components/IndiaMovieModal";
import { indiaBoxOfficeChartQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";

const LANGUAGE_DOT: Record<string, string> = {
  Telugu: "bg-amber-400",
  Hindi: "bg-orange-400",
  Tamil: "bg-rose-500",
  Malayalam: "bg-emerald-400",
  Kannada: "bg-pink-500",
  Gujarati: "bg-sky-400",
  English: "bg-indigo-400",
};

export function IndiaBoxOfficeWidgets() {
  const [showAll, setShowAll] = useState(false);
  const [selectedCpid, setSelectedCpid] = useState<number | null>(null);
  const { data, isLoading } = useQuery(indiaBoxOfficeChartQuery(25));
  const leaderboard = data?.data ?? null;
  const allEntries = leaderboard?.entries ?? [];
  const visibleEntries = showAll ? allEntries : allEntries.slice(0, 10);
  const maxTodayGross = Math.max(...allEntries.map((e) => e.todayGross), 1);

  return (
    <>
      <section
        aria-label="India Box Office Chart"
        className="overflow-hidden rounded-xl border bg-card/80 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <IndianRupee className="size-4 text-primary" />
              <h2 className="font-display text-base font-bold tracking-tight sm:text-lg">
                India Box Office
              </h2>
              {leaderboard?.asOf && (
                <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {leaderboard.asOf}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Daily India collections in INR · Click any title for full run breakdown
              {leaderboard?.quota?.detailsFetchAllowed === false && (
                <span className="ml-2 text-amber-400">
                  (Uncached titles paused to preserve monthly API quota)
                </span>
              )}
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-2 p-4 sm:p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-md bg-muted/60" />
            ))}
          </div>
        ) : visibleEntries.length === 0 ? (
          <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-muted-foreground">
            <Film className="size-4" />
            <span>{data?.error ?? "India box office data is syncing. Check back shortly."}</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b bg-muted/30 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="w-12 px-3 py-2.5 sm:px-4">#</th>
                  <th className="px-2 py-2.5">Film</th>
                  <th className="px-3 py-2.5 text-right text-amber-400">Today ↓</th>
                  <th className="hidden px-3 py-2.5 text-right sm:table-cell">vs yday</th>
                  <th className="hidden px-3 py-2.5 text-right md:table-cell">Seats filled</th>
                  <th className="px-3 py-2.5 text-right sm:px-4">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visibleEntries.map((entry) => {
                  const barPct = Math.max(8, Math.round((entry.todayGross / maxTodayGross) * 100));
                  const dotClass = (entry.language && LANGUAGE_DOT[entry.language]) || "bg-muted-foreground";
                  const canOpen = entry.hasDetails !== false || (leaderboard?.quota?.detailsFetchAllowed ?? true);
                  return (
                    <tr
                      key={entry.cpid}
                      onClick={() => {
                        if (canOpen) setSelectedCpid(entry.cpid);
                      }}
                      title={canOpen ? undefined : "Details paused to preserve monthly API quota"}
                      className={cn(
                        "group transition-colors",
                        canOpen ? "cursor-pointer hover:bg-muted/40" : "cursor-not-allowed opacity-70",
                      )}
                    >
                      <td className="px-3 py-2.5 font-semibold tabular-nums sm:px-4">
                        <div className="leading-tight">{entry.rank}</div>
                        {entry.rankDelta != null && entry.rankDelta !== 0 ? (
                          <span
                            className={cn(
                              "text-[10px] font-semibold",
                              entry.rankDelta > 0 ? "text-emerald-500" : "text-rose-500",
                            )}
                          >
                            {entry.rankDelta > 0 ? `▲${entry.rankDelta}` : `▼${Math.abs(entry.rankDelta)}`}
                          </span>
                        ) : (
                          <span className="text-[10px] text-muted-foreground">-</span>
                        )}
                      </td>

                      <td className="px-2 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="h-11 w-8 shrink-0 overflow-hidden rounded bg-muted">
                            {entry.posterUrl ? (
                              <img
                                src={entry.posterUrl}
                                alt={entry.title}
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-muted-foreground/60">
                                <Film className="size-3.5" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="line-clamp-1 font-semibold group-hover:text-primary">
                              {entry.title}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                              {entry.language && (
                                <span className="inline-flex items-center gap-1">
                                  <span className={cn("size-1.5 rounded-full", dotClass)} />
                                  {entry.language}
                                </span>
                              )}
                              {entry.dayNumber && <span>Day {entry.dayNumber}</span>}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                        <div className="relative ml-auto inline-flex min-w-[76px] items-center justify-end overflow-hidden rounded px-2 py-1">
                          <span
                            className="absolute inset-y-0 right-0 rounded bg-amber-500/20"
                            style={{ width: `${barPct}%` }}
                          />
                          <span className="relative">{formatInrCr(entry.todayGross)}</span>
                        </div>
                      </td>

                      <td className="hidden px-3 py-2.5 text-right tabular-nums sm:table-cell">
                        {entry.vsYdayPct == null ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          <span
                            className={cn(
                              "font-medium",
                              entry.vsYdayPct >= 0 ? "text-emerald-500" : "text-rose-500",
                            )}
                          >
                            {entry.vsYdayPct >= 0 ? "▲" : "▼"} {Math.abs(entry.vsYdayPct)}%
                          </span>
                        )}
                      </td>

                      <td className="hidden px-3 py-2.5 text-right tabular-nums md:table-cell">
                        <span
                          className={cn(
                            entry.seatsFilledPct >= 20 ? "font-semibold text-amber-400" : "text-foreground",
                          )}
                        >
                          {entry.seatsFilledPct.toFixed(1)}%
                        </span>
                      </td>

                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums sm:px-4">
                        <span className="inline-flex items-center gap-1">
                          {formatInrCr(entry.totalGross)}
                          {canOpen && (
                            <ChevronRight className="size-3.5 text-muted-foreground opacity-60 group-hover:opacity-100" />
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {allEntries.length > 10 && (
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="w-full border-t bg-muted/20 py-2.5 text-center text-xs font-medium text-muted-foreground hover:bg-muted/40 hover:text-foreground"
              >
                {showAll ? "Show top 10" : `Show ${allEntries.length - 10} more`}
              </button>
            )}
          </div>
        )}
      </section>

      <IndiaMovieModal cpid={selectedCpid} onClose={() => setSelectedCpid(null)} />
    </>
  );
}
