import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminLink } from "./AdminLink";
import { useAdminSession } from "./AdminSession";
import type { DeliverySearch } from "./DeliveryDetail";
import { deliveryQueryKey, failedDeliveriesKey, type Delivery } from "./delivery-queries";
import { operationsDeliveryKey, operationsRunKey } from "./operations-types";
import { api } from "./queries";
import { outcomeLabels, platformLabels, socialLedgerKey, socialPlatforms, socialReportKey, type SocialPlatform } from "./social-types";

type RecoveryAction =
  | { action: "link-post"; version: string; postUrl: string; confirmedExisting: true }
  | { action: "repost"; version: string; destination: SocialPlatform; requestId: string };

export function DeliveryRecovery({ delivery, search, busy }: { delivery: Delivery; search: DeliverySearch; busy: boolean }) {
  const { csrf } = useAdminSession();
  const cache = useQueryClient();
  const [permalink, setPermalink] = useState("");
  const [verifiedVersion, setVerifiedVersion] = useState<string | null>(null);
  const [destination, setDestination] = useState<SocialPlatform | "">("");
  const [repostConfirmed, setRepostConfirmed] = useState(false);
  const previousRequest = useRef<{ destination: SocialPlatform; version: string; requestId: string } | null>(null);
  const action = useMutation({
    mutationFn: ({ action: command, ...body }: RecoveryAction) => api<{ data: Delivery }>(
      "v2/publishing/deliveries/" + encodeURIComponent(delivery.id) + "/" + command, {
        method: "POST", headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify(body),
      },
    ),
    onSuccess: (result, choice) => {
      if (choice.action === "link-post") {
        cache.setQueryData(deliveryQueryKey(delivery.id), { data: { ...delivery, ...result.data } });
        setVerifiedVersion(null);
      } else {
        previousRequest.current = null;
        setRepostConfirmed(false);
        setDestination("");
      }
      for (const queryKey of [failedDeliveriesKey, socialReportKey, socialLedgerKey, operationsDeliveryKey, operationsRunKey]) {
        void cache.invalidateQueries({ queryKey });
      }
    },
    onSettled: () => void cache.invalidateQueries({ queryKey: deliveryQueryKey(delivery.id) }),
  });
  const disabled = busy || action.isPending;
  const destinations = delivery.repostDestinations ?? [];
  function link(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || verifiedVersion !== delivery.version || !permalink.trim()) return;
    action.mutate({ action: "link-post", version: verifiedVersion, postUrl: permalink.trim(), confirmedExisting: true });
  }
  function repost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || !destination || !repostConfirmed) return;
    const prior = previousRequest.current;
    const requestId = prior?.destination === destination && prior.version === delivery.version ? prior.requestId : crypto.randomUUID();
    previousRequest.current = { destination, version: delivery.version, requestId };
    action.mutate({ action: "repost", destination, version: delivery.version, requestId });
  }
  return (
    <>
      {delivery.outcome === "uncertain" && (
        <form aria-label="Link an existing post" className="space-y-3 rounded-xl border bg-card p-4" onSubmit={link}>
          <h2 className="font-display text-lg font-semibold">Link an existing post</h2>
          <label className="grid gap-1.5 text-sm">Post permalink
            <Input required type="url" maxLength={2048} placeholder="https://…" value={permalink}
              onChange={(event) => { setPermalink(event.target.value); setVerifiedVersion(null); }} disabled={disabled} />
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 accent-primary" checked={verifiedVersion === delivery.version}
              onChange={(event) => setVerifiedVersion(event.target.checked ? delivery.version : null)} disabled={disabled} />
            I opened the post and verified that this delivery was published on the destination.
          </label>
          <Button type="submit" disabled={disabled || verifiedVersion !== delivery.version || !permalink.trim()}>Link verified post</Button>
        </form>
      )}
      {delivery.status === "sent" && destinations.length > 0 && (
        <form aria-label="Repost to one platform" className="space-y-3 rounded-xl border bg-card p-4" onSubmit={repost}>
          <h2 className="font-display text-lg font-semibold">Repost to one platform</h2>
          <label className="grid w-fit gap-1.5 text-sm">Repost destination
            <select value={destination} className="h-9 rounded-md border bg-background px-2" required disabled={disabled}
              onChange={(event) => {
                setDestination(socialPlatforms.find((platform) => platform === event.target.value) ?? "");
                setRepostConfirmed(false);
              }}>
              <option value="">Select a platform</option>
              {destinations.map((platform) => <option key={platform} value={platform}>{platformLabels[platform]}</option>)}
            </select>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1 accent-primary" checked={repostConfirmed} disabled={disabled || !destination}
              onChange={(event) => setRepostConfirmed(event.target.checked)} />
            I want to queue a separate post to the selected platform.
          </label>
          <Button type="submit" disabled={disabled || !destination || !repostConfirmed}>Queue repost</Button>
        </form>
      )}
      {action.isSuccess && action.variables.action === "link-post" && <p role="status" className="text-sm">Verification saved.</p>}
      {action.isSuccess && action.variables.action === "repost" && <p role="status" className="text-sm">
        Repost queued · <AdminLink to="/v2/publishing/deliveries/$id" params={{ id: action.data.data.id }} search={search}
          className="text-primary underline">Open delivery #{action.data.data.id}</AdminLink>
      </p>}
      {action.isError && <p role="alert" className="text-sm text-destructive">{action.error.message}</p>}
      {(delivery.repostOfDeliveryId || (delivery.reposts?.length ?? 0) > 0) && (
        <section className="space-y-2 rounded-xl border bg-card p-4">
          <h2 className="font-display text-lg font-semibold">Repost history</h2>
          {delivery.repostOfDeliveryId && <AdminLink to="/v2/publishing/deliveries/$id"
            params={{ id: delivery.repostOfDeliveryId }} search={search} className="text-sm text-primary underline">
            Open source delivery #{delivery.repostOfDeliveryId}
          </AdminLink>}
          <ul className="divide-y text-sm">
            {delivery.reposts?.map((row) => <li key={row.id} className="flex justify-between gap-3 py-2">
              <AdminLink to="/v2/publishing/deliveries/$id" params={{ id: row.id }} search={search} className="text-primary underline">
                {platformLabels[row.destination]} #{row.id}
              </AdminLink>
              <span>{outcomeLabels[row.status]}</span>
            </li>)}
          </ul>
        </section>
      )}
    </>
  );
}
