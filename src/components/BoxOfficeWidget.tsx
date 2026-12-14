import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ArrowUpRight, Film, Minus, Ticket } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { boxOfficeChartQuery } from "@/lib/queries";
import type { BoxOfficeEntry, BoxOfficeMarket } from "@/lib/movies.types";
import { cn } from "@/lib/utils";

const MARKETS: { id: BoxOfficeMarket; label: string }[] = [
  { id: "domestic", label: "Domestic Weekend" },
  { id: "worldwide", label: "Worldwide" },
];

function RankMovement({ entry }: { entry: BoxOfficeEntry }) {
  if (entry.isNew) {
    return (
      <Badge variant="secondary" className="px-1.5 py-0 text-[10px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
        New
      </Badge>
    );
  }
  if (entry.prevRank == null) {
    return <Minus className="size-3 text-muted-foreground/50" aria-label="No prior rank" />;
  }
  if (entry.rank < entry.prevRank) {
    return <ArrowUp className="size-3 text-emerald-500" aria-label={`Up from #${entry.prevRank}`} />;
  }
  if (entry.rank > entry.prevRank) {
    return <ArrowDown className="size-3 text-rose-500" aria-label={`Down from #${entry.prevRank}`} />;
  }
  return <Minus className="size-3 text-muted-foreground/50" aria-label="Unchanged" />;
}

export function BoxOfficeWidget({
  defaultMarket = "domestic",
  limit = 10,
  footerSlot,
}: {
  defaultMarket?: BoxOfficeMarket;
  limit?: number;
  footerSlot?: ReactNode;
}) {
  const [market, setMarket] = useState<BoxOfficeMarket>(defaultMarket);
  const { data, isLoading } = useQuery(boxOfficeChartQuery(market, limit));
  const chart = data?.data ?? null;
  const entries = chart?.entries ?? [];

  return (
    <section
      aria-label="Box Office Chart"
      className="overflow-hidden rounded-xl border bg-card/80 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Ticket className="size-4 text-primary" />
            <h2 className="font-display text-base font-bold tracking-tight sm:text-lg">
              Box Office Leaderboard
            </h2>
            {chart?.periodLabel && (
              <span className="hidden rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground sm:inline-block">
                {chart.periodLabel}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Live chart data from{" "}
            <a
              href={chart?.sourceUrl ?? "https://www.boxofficemojo.com/weekend/"}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 font-medium text-foreground hover:text-primary hover:underline"
            >
              Box Office Mojo
              <ArrowUpRight className="size-3" />
            </a>
          </p>
        </div>

        <div
          role="group"
          aria-label="Box office market"
          className="inline-flex items-center rounded-lg border bg-background/60 p-0.5"
        >
          {MARKETS.map((m) => {
            const active = market === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-pressed={active}
                onClick={() => setMarket(m.id)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {m.label}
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
      ) : entries.length === 0 ? (
        <div className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-muted-foreground">
          <Film className="size-4" />
          <span>{data?.error ?? "Box office chart data is currently unavailable."}</span>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b bg-muted/30 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="w-16 px-4 py-2.5 sm:px-5">#</th>
                <th className="px-3 py-2.5">Title</th>
                {market === "domestic" ? (
                  <>
                    <th className="px-3 py-2.5 text-right">Weekend</th>
                    <th className="hidden px-3 py-2.5 text-right sm:table-cell">%± LW</th>
                    <th className="hidden px-3 py-2.5 text-right md:table-cell">Theaters</th>
                    <th className="px-4 py-2.5 text-right sm:px-5">Total Gross</th>
                  </>
                ) : (
                  <>
                    <th className="hidden px-3 py-2.5 text-right sm:table-cell">Domestic</th>
                    <th className="hidden px-3 py-2.5 text-right md:table-cell">International</th>
                    <th className="px-4 py-2.5 text-right sm:px-5">Worldwide</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y">
              {entries.map((entry) => {
                const isPositive = entry.changePct?.startsWith("+");
                const isNegative = entry.changePct?.startsWith("-");
                return (
                  <tr key={`${entry.rank}-${entry.title}`} className="transition-colors hover:bg-muted/30">
                    <td className="px-4 py-2.5 font-semibold tabular-nums sm:px-5">
                      <div className="flex items-center gap-1.5">
                        <span className="w-4 text-right">{entry.rank}</span>
                        <RankMovement entry={entry} />
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-medium">
                      <a
                        href={entry.mojoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="line-clamp-1 hover:text-primary hover:underline"
                      >
                        {entry.title}
                      </a>
                      {entry.distributor && (
                        <span className="block text-[11px] font-normal text-muted-foreground">
                          {entry.distributor}
                          {entry.weeksInRelease ? ` · Wk ${entry.weeksInRelease}` : ""}
                        </span>
                      )}
                    </td>
                    {market === "domestic" ? (
                      <>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                          {entry.weekendGross ?? "—"}
                        </td>
                        <td
                          className={cn(
                            "hidden px-3 py-2.5 text-right tabular-nums sm:table-cell",
                            isPositive && "text-emerald-500",
                            isNegative && "text-rose-500",
                            !isPositive && !isNegative && "text-muted-foreground",
                          )}
                        >
                          {entry.changePct ?? "—"}
                        </td>
                        <td className="hidden px-3 py-2.5 text-right tabular-nums text-muted-foreground md:table-cell">
                          {entry.theaters ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums sm:px-5">
                          {entry.totalGross}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="hidden px-3 py-2.5 text-right tabular-nums text-muted-foreground sm:table-cell">
                          {entry.domesticGross ?? "—"}
                        </td>
                        <td className="hidden px-3 py-2.5 text-right tabular-nums text-muted-foreground md:table-cell">
                          {entry.internationalGross ?? "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums sm:px-5">
                          {entry.totalGross}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {footerSlot && <div className="border-t bg-muted/20 px-4 py-3 sm:px-5">{footerSlot}</div>}
    </section>
  );
}
