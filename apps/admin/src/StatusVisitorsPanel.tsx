import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyRow, Pill, Section, Tile } from "@/components/StatusPrimitives";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ago, type AnalyticsDays, type VisitorAnalyticsResult } from "@/lib/status.types";

const WINDOWS: { id: AnalyticsDays; label: string }[] = [
  { id: "7", label: "7d" },
  { id: "30", label: "30d" },
  { id: "90", label: "90d" },
  { id: "all", label: "All time" },
];

export function StatusVisitorsPanel({ now }: { now: number }) {
  const [days, setDays] = useState<AnalyticsDays>("30");

  const { data, isPending, isFetching, error } = useQuery<VisitorAnalyticsResult>({
    queryKey: ["status", "visitors", days],
    queryFn: async () => {
      const res = await fetch(`/api/visitors?days=${days}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as VisitorAnalyticsResult;
    },
    refetchInterval: 60_000,
  });

  const v = data?.visitors ?? null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {WINDOWS.map((w) => (
            <Button
              key={w.id}
              type="button"
              size="sm"
              variant={days === w.id ? "default" : "outline"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setDays(w.id)}
            >
              {w.label}
            </Button>
          ))}
        </div>
        {isFetching && <span className="text-xs text-muted-foreground">Refreshing…</span>}
      </div>

      {(error || data?.error) && (
        <Alert variant="destructive">
          <AlertTitle>Visitor analytics unavailable</AlertTitle>
          <AlertDescription>{data?.error ?? (error instanceof Error ? error.message : String(error))}</AlertDescription>
        </Alert>
      )}

      {isPending && !v ? (
        <p className="text-sm text-muted-foreground">Loading visitor analytics…</p>
      ) : !v ? null : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Tile label="Unique visitors" value={v.overview.uniqueVisitors} />
            <Tile label="Pageviews" value={v.overview.totalPageviews} />
            <Tile label="Sessions" value={v.overview.totalSessions} />
            <Tile label="Countries" value={v.overview.countriesCount} />
            <Tile label="Active (24h)" value={v.overview.activeLast24h} />
            <Tile label="New visitors" value={v.overview.newVisitors} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="Top countries">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Country</TableHead>
                    <TableHead className="text-right">Visitors</TableHead>
                    <TableHead className="text-right">Views</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {v.byCountry.length === 0 ? (
                    <EmptyRow cols={3} text="No country data yet." />
                  ) : (
                    v.byCountry.map((row) => (
                      <TableRow key={row.country}>
                        <TableCell className="font-medium">{row.country}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.visitors}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.pageviews}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Section>

            <Section title="Top cities">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>City</TableHead>
                    <TableHead>Country</TableHead>
                    <TableHead className="text-right">Visitors</TableHead>
                    <TableHead className="text-right">Views</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {v.byCity.length === 0 ? (
                    <EmptyRow cols={4} text="No city data yet." />
                  ) : (
                    v.byCity.map((row) => (
                      <TableRow key={`${row.city}-${row.country}`}>
                        <TableCell className="font-medium">{row.city}</TableCell>
                        <TableCell>{row.country}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.visitors}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.pageviews}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Section>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="Traffic sources (UTM & referrers)">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Source</TableHead>
                    <TableHead className="text-right">Visitors</TableHead>
                    <TableHead className="text-right">Views</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {v.bySource.length === 0 ? (
                    <EmptyRow cols={3} text="No source data yet." />
                  ) : (
                    v.bySource.map((row) => (
                      <TableRow key={row.source}>
                        <TableCell className="max-w-[220px] truncate font-medium">{row.source}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.visitors}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.pageviews}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Section>

            <Section title="Top pages">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Path</TableHead>
                    <TableHead className="text-right">Visitors</TableHead>
                    <TableHead className="text-right">Views</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {v.topPages.length === 0 ? (
                    <EmptyRow cols={3} text="No pageview data yet." />
                  ) : (
                    v.topPages.map((row) => (
                      <TableRow key={row.path}>
                        <TableCell className="max-w-[240px] truncate font-mono text-xs">{row.path}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.visitors}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.pageviews}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Section>
          </div>

          <Section title="Recent fingerprints">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Visitor ID</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Device</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Last path</TableHead>
                  <TableHead className="text-right">Views</TableHead>
                  <TableHead className="text-right">Last seen</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {v.recentVisitors.length === 0 ? (
                  <EmptyRow cols={7} text="No visitors recorded yet." />
                ) : (
                  v.recentVisitors.map((row) => (
                    <TableRow key={row.visitorId}>
                      <TableCell className="font-mono text-xs">{row.visitorId.slice(0, 12)}…</TableCell>
                      <TableCell className="text-xs">
                        {[row.city, row.country].filter(Boolean).join(", ") || "Unknown"}
                      </TableCell>
                      <TableCell className="text-xs">
                        {[row.deviceType, row.browser, row.os].filter(Boolean).join(" · ")}
                      </TableCell>
                      <TableCell>
                        <Pill tone="ok">{row.firstUtmSource || "direct"}</Pill>
                      </TableCell>
                      <TableCell className="max-w-[180px] truncate font-mono text-xs">
                        {row.lastPath || "/"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{row.pageviewCount}</TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground">
                        {ago(row.lastSeenAt, now)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Section>
        </>
      )}
    </div>
  );
}
