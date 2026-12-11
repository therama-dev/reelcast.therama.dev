import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AdminLink } from "./AdminLink";
import { useAdminSession } from "./AdminSession";
import { DeliveryRecovery } from "./DeliveryRecovery";
import { deliveryQueryKey, failedDeliveriesKey, type Delivery } from "./delivery-queries";
import { operationsDeliveryKey, operationsRunKey } from "./operations-types";
import { api } from "./queries";
import { deliveryRoute, type createAdminRouter } from "./router";
import { outcomeLabels, socialLedgerKey, socialReportKey } from "./social-types";

type AdminRouter = ReturnType<typeof createAdminRouter>;

const statusLabels: Record<Delivery["status"], string> = {
  pending: "Queued",
  sending: "Sending",
  sent: "Sent",
  failed: "Failed",
};

const timeFormat = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "Asia/Kolkata",
});

function formatTime(value: string | null) {
  return value ? timeFormat.format(new Date(value)) + " IST" : "—";
}

export function DeliveryDetail() {
  const { id } = useParams({ strict: false }) as { id: string };
  const search = deliveryRoute.useSearch<AdminRouter>();
  const { csrf } = useAdminSession();
  const cache = useQueryClient();
  const [confirmedVersion, setConfirmedVersion] = useState<string | null>(null);
  const path = "v2/publishing/deliveries/" + encodeURIComponent(id);
  const query = useQuery({
    queryKey: deliveryQueryKey(id),
    queryFn: ({ signal }) => api<{ data: Delivery }>(path, { signal }),
    refetchInterval: ({ state }) => {
      const status = state.data?.data.status;
      return status === "pending" || status === "sending" ? 5_000 : false;
    },
  });
  const delivery = query.data?.data;
  const retry = useMutation({
    mutationFn: (version: string) => api<{ data: Delivery }>(path + "/retry", {
      method: "POST",
      headers: { "content-type": "application/json", "x-csrf-token": csrf },
      body: JSON.stringify({ confirmedMissing: true, version }),
    }),
    onMutate: () => cache.cancelQueries({ queryKey: deliveryQueryKey(id) }),
    onSuccess: (result) => {
      cache.setQueryData(deliveryQueryKey(id), result);
      void cache.invalidateQueries({ queryKey: failedDeliveriesKey });
      void cache.invalidateQueries({ queryKey: socialReportKey });
      void cache.invalidateQueries({ queryKey: socialLedgerKey });
      void cache.invalidateQueries({ queryKey: operationsDeliveryKey });
      void cache.invalidateQueries({ queryKey: operationsRunKey });
    },
    onSettled: () => {
      setConfirmedVersion(null);
      void cache.invalidateQueries({ queryKey: deliveryQueryKey(id) });
    },
  });

  const facts = delivery ? [
    ["Delivery", "#" + delivery.id],
    ["Attempts", delivery.attempts],
    ["Event", delivery.eventKey],
    ["Queued", formatTime(delivery.createdAt)],
    ...(delivery.claimedAt ? [["Claimed", formatTime(delivery.claimedAt)]] : []),
    ...(delivery.status === "pending" ? [["Next attempt", formatTime(delivery.nextAttemptAt)]] : []),
    ["Last manual retry", formatTime(delivery.manualRetryAt)],
    ["Sent", formatTime(delivery.sentAt)],
    ...(delivery.postVerifiedAt ? [["Post verified", formatTime(delivery.postVerifiedAt)]] : []),
  ] : [];

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-7 sm:px-6">
      <DeliveryBackLink search={search} />
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm capitalize text-muted-foreground">{delivery?.destination ?? "Publishing"}</p>
          <h1 className="break-words font-display text-3xl font-semibold">{delivery?.title ?? "Delivery"}</h1>
        </div>
        <Button variant="outline" size="sm" onClick={() => void query.refetch()} disabled={query.isFetching || retry.isPending}>
          Check status
        </Button>
      </header>
      {query.isPending && <p role="status">Loading delivery…</p>}
      {query.isError && <p role="alert" className="text-destructive">{query.error.message}</p>}
      {delivery && (
        <>
          <section aria-labelledby="delivery-result" className="space-y-4 rounded-xl border bg-card p-4 sm:p-5">
            <div>
              <h2 id="delivery-result" className="font-display text-lg font-semibold">Delivery result</h2>
              <p role="status" className="mt-1 font-medium">{delivery.outcome === "uncertain" ? outcomeLabels.uncertain : statusLabels[delivery.status]}</p>
              {delivery.status === "pending" && (
                <p className="text-sm text-muted-foreground">
                  Waiting for the worker. Next eligible attempt {formatTime(delivery.nextAttemptAt)}.
                  Platform limits can delay sending.
                </p>
              )}
              {delivery.lastError && <p className="mt-1 text-sm text-muted-foreground">{delivery.postVerifiedAt && "Original delivery error · "}{delivery.lastError}</p>}
            </div>
            <dl className="grid gap-x-6 gap-y-3 border-t pt-4 sm:grid-cols-2">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="break-words text-sm font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-4 text-sm">
              {delivery.articleUrl && <a href={delivery.articleUrl} target="_blank" rel="noreferrer" className="text-primary underline">Open article</a>}
              {delivery.postUrl && (
                <a href={delivery.postUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary underline">
                  Open published post <ExternalLink aria-hidden="true" className="size-3.5" />
                </a>
              )}
              {delivery.status === "sent" && !delivery.postUrl && <p className="text-muted-foreground">The worker recorded a successful send. No post link was returned.</p>}
            </div>
          </section>
          {delivery.status === "failed" && (
            <section aria-labelledby="delivery-retry" className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
              <h2 id="delivery-retry" className="font-display text-lg font-semibold">Retry delivery</h2>
              {delivery.retryBlocked ? <p className="text-sm text-muted-foreground">{delivery.retryBlocked}</p> : (
                <>
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-1 accent-primary"
                      checked={confirmedVersion === delivery.version}
                      disabled={retry.isPending || query.isError}
                      onChange={(event) => setConfirmedVersion(event.target.checked ? delivery.version : null)} />
                    I checked the destination and confirmed that this post is missing.
                  </label>
                  <Button disabled={confirmedVersion !== delivery.version || retry.isPending || query.isError}
                    onClick={() => retry.mutate(delivery.version)}>
                    {retry.isPending ? "Queuing…" : "Queue retry"}
                  </Button>
                </>
              )}
            </section>
          )}
          <DeliveryRecovery key={delivery.id} delivery={delivery} search={search} busy={retry.isPending || query.isError} />
          {retry.isError && <p className="text-destructive" role="alert">{retry.error.message}</p>}
        </>
      )}
    </main>
  );
}

export type DeliverySearch = ReturnType<typeof deliveryRoute.useSearch<AdminRouter>>;

function DeliveryBackLink({ search }: { search: DeliverySearch }) {
  const style = "inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground";
  const arrow = <ArrowLeft aria-hidden="true" className="size-4" />;
  if (search.origin === "social") {
    const { origin: _origin, ...filters } = search;
    return <AdminLink to="/v2/analytics/social" search={filters} hash="social-deliveries" className={style}>{arrow} Social analytics</AdminLink>;
  }
  if (search.origin === "operations") {
    const { origin: _origin, ...filters } = search;
    return <AdminLink to="/v2/operations" search={filters} className={style}>{arrow} Delivery history</AdminLink>;
  }
  if (search.origin === "run") {
    const { runJob, runId, origin: _origin, ...filters } = search;
    return <AdminLink to="/v2/operations/runs/$job/$id" params={{ job: runJob, id: runId }} search={filters} className={style}>{arrow} Run details</AdminLink>;
  }
  return <AdminLink to="/v2" className={style}>{arrow} Overview</AdminLink>;
}
