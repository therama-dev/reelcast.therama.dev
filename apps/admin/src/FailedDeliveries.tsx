import { useInfiniteQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AdminLink } from "./AdminLink";
import { failedDeliveriesKey } from "./delivery-queries";
import { api } from "./queries";
import type { FailedDeliveryPage } from "./delivery-queries";

export function FailedDeliveries() {
  const query = useInfiniteQuery({
    queryKey: failedDeliveriesKey,
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) => api<FailedDeliveryPage>(
      "v2/publishing/deliveries" + (pageParam ? "?before=" + encodeURIComponent(pageParam) : ""),
      { signal },
    ),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    refetchInterval: 30_000,
  });
  const deliveries = query.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <section aria-labelledby="failed-deliveries" className="overflow-hidden rounded-xl border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b p-4">
        <h2 id="failed-deliveries" className="font-display text-lg font-semibold">Failed deliveries</h2>
        <Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.refetch()}>
          Refresh
        </Button>
      </header>
      {query.isPending && <p className="p-4 text-sm text-muted-foreground" role="status">Loading failed deliveries…</p>}
      {query.isError && <p className="p-4 text-sm text-destructive" role="alert">Could not refresh failed deliveries. Try again.</p>}
      {query.isSuccess && deliveries.length === 0 && (
        <p className="p-4 text-sm text-muted-foreground">No failed deliveries.</p>
      )}
      <ul className="divide-y">
        {deliveries.map((delivery) => (
          <li key={delivery.id}>
            <AdminLink to="/v2/publishing/deliveries/$id" params={{ id: delivery.id }}
              className="flex items-center gap-3 p-4 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
              <span className="min-w-0 flex-1">
                <span className="block break-words font-medium">{delivery.title}</span>
                <span className="block text-sm text-muted-foreground">
                  <span className="capitalize">{delivery.destination}</span> · Delivery #{delivery.id}
                  {delivery.lastError && <> · {delivery.lastError}</>}
                </span>
              </span>
              <span className="shrink-0 text-sm font-medium text-primary">Inspect</span>
              <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-primary" />
            </AdminLink>
          </li>
        ))}
      </ul>
      {query.hasNextPage && (
        <div className="border-t p-4">
          <Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => void query.fetchNextPage()}>
            {query.isFetchingNextPage ? "Loading…" : "Load older failures"}
          </Button>
        </div>
      )}
    </section>
  );
}
