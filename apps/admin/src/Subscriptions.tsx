import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useAdminSession } from "./AdminSession";
import { historyTime } from "./operations-types";
import { api } from "./queries";

type Channel = "email" | "telegram" | "slack";
type AdminChannel = "email" | "telegram";

const CHANNELS: ReadonlyArray<{ id: Channel; label: string }> = [
  { id: "email", label: "Email" },
  { id: "telegram", label: "Telegram" },
  { id: "slack", label: "Slack" },
];

const ADMIN_CHANNELS: ReadonlyArray<{ id: AdminChannel; label: string }> = [
  { id: "email", label: "Email" },
  { id: "telegram", label: "Telegram" },
];

interface SubscriptionItem {
  key: string;
  name: string;
  description: string;
  category: "scrape_report" | "outage_alert" | "quality_alert";
  enabled: boolean;
  config: Record<string, unknown>;
  sortOrder: number;
  updatedAt: string;
}

interface AdminContact {
  id: string;
  name: string;
  active: boolean;
  email: string;
  telegram: string;
  slack: string;
  createdAt: string;
  updatedAt: string;
}

interface Assignment {
  subscriptionKey: string;
  adminId: string;
  channel: Channel;
}

interface DispatchRow {
  id: string;
  subscriptionKey: string;
  channel: Channel;
  triggerRef: string | null;
  subject: string;
  status: string;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  error: string | null;
  createdAt: string;
}

interface SubscriptionsPayload {
  senderEmail: string;
  channelsConfigured: Record<Channel, boolean>;
  items: SubscriptionItem[];
  admins: AdminContact[];
  assignments: Assignment[];
  dispatches: DispatchRow[];
}

export function Subscriptions() {
  const { csrf } = useAdminSession();
  const queryClient = useQueryClient();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [telegram, setTelegram] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const query = useQuery({
    queryKey: ["admin", "subscriptions"],
    queryFn: ({ signal }) => api<SubscriptionsPayload>("v2/system/subscriptions", { signal }),
    staleTime: 15_000,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin", "subscriptions"] });

  const toggleItemMutation = useMutation({
    mutationFn: (vars: { key: string; enabled?: boolean; config?: Record<string, unknown> }) =>
      api(`v2/system/subscriptions/items/${encodeURIComponent(vars.key)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ enabled: vars.enabled, config: vars.config }),
      }),
    onSuccess: () => {
      invalidate();
      setBanner({ kind: "ok", text: "Subscription setting updated." });
    },
    onError: (err: Error) => setBanner({ kind: "err", text: err.message }),
  });

  const saveAdminMutation = useMutation({
    mutationFn: (vars: {
      id?: string;
      name: string;
      email: string;
      telegram: string;
    }) => {
      const path = vars.id
        ? `v2/system/subscriptions/admins/${encodeURIComponent(vars.id)}`
        : "v2/system/subscriptions/admins";
      return api(path, {
        method: vars.id ? "PATCH" : "POST",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({
          name: vars.name,
          email: vars.email,
          telegram: vars.telegram,
        }),
      });
    },
    onSuccess: () => {
      resetForm();
      invalidate();
      setBanner({ kind: "ok", text: editingId ? "Admin updated." : "Admin added." });
    },
    onError: (err: Error) => setBanner({ kind: "err", text: err.message }),
  });

  const toggleAdminActiveMutation = useMutation({
    mutationFn: (vars: { id: string; active: boolean }) =>
      api(`v2/system/subscriptions/admins/${encodeURIComponent(vars.id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ active: vars.active }),
      }),
    onSuccess: () => invalidate(),
    onError: (err: Error) => setBanner({ kind: "err", text: err.message }),
  });

  const deleteAdminMutation = useMutation({
    mutationFn: (id: string) =>
      api(`v2/system/subscriptions/admins/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { "x-csrf-token": csrf },
      }),
    onSuccess: () => {
      invalidate();
      setBanner({ kind: "ok", text: "Admin deleted." });
    },
    onError: (err: Error) => setBanner({ kind: "err", text: err.message }),
  });

  const toggleAssignmentMutation = useMutation({
    mutationFn: (vars: { subscriptionKey: string; adminId: string; channel: Channel; enabled: boolean }) =>
      api(`v2/system/subscriptions/items/${encodeURIComponent(vars.subscriptionKey)}/assignments`, {
        method: "PUT",
        headers: { "content-type": "application/json", "x-csrf-token": csrf },
        body: JSON.stringify({ adminId: vars.adminId, channel: vars.channel, enabled: vars.enabled }),
      }),
    onSuccess: () => invalidate(),
    onError: (err: Error) => setBanner({ kind: "err", text: err.message }),
  });

  const testMutation = useMutation({
    mutationFn: (key: string) =>
      api<{ status: string; sentCount: number; failedCount: number; error?: string }>(
        `v2/system/subscriptions/items/${encodeURIComponent(key)}/test`,
        {
          method: "POST",
          headers: { "content-type": "application/json", "x-csrf-token": csrf },
          body: "{}",
        },
      ),
    onSuccess: (res) => {
      invalidate();
      if (res.status === "sent") {
        setBanner({ kind: "ok", text: `Test notification sent (${res.sentCount} delivered).` });
      } else {
        setBanner({ kind: "err", text: res.error ?? `Test dispatch finished with status: ${res.status}` });
      }
    },
    onError: (err: Error) => setBanner({ kind: "err", text: err.message }),
  });

  function resetForm() {
    setEditingId(null);
    setName("");
    setEmail("");
    setTelegram("");
  }

  function startEdit(admin: AdminContact) {
    setEditingId(admin.id);
    setName(admin.name);
    setEmail(admin.email);
    setTelegram(admin.telegram);
  }

  function handleSaveAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setBanner({ kind: "err", text: "Admin name is required." });
      return;
    }
    saveAdminMutation.mutate({
      ...(editingId ? { id: editingId } : {}),
      name: name.trim(),
      email: email.trim(),
      telegram: telegram.trim(),
    });
  }

  const data = query.data;
  const items = data?.items ?? [];
  const admins = data?.admins ?? [];
  const assignments = data?.assignments ?? [];
  const dispatches = data?.dispatches ?? [];

  function isAssigned(subscriptionKey: string, adminId: string, channel: Channel) {
    return assignments.some(
      (a) => a.subscriptionKey === subscriptionKey && a.adminId === adminId && a.channel === channel,
    );
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6">
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-semibold">Admins &amp; Subscriptions</h1>
        <p className="text-sm text-muted-foreground">
          Configure Admins with Email, Telegram, and Slack, then select which Admins receive each report or outage alert.
        </p>
      </header>

      {data && (
        <div className="flex flex-wrap gap-2 text-xs">
          {CHANNELS.map((ch) => {
            const ok = data.channelsConfigured[ch.id];
            return (
              <span
                key={ch.id}
                className={`rounded-full border px-2.5 py-0.5 ${
                  ok
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-border bg-muted text-muted-foreground"
                }`}
              >
                {ch.label}: {ok ? "Configured" : "Pending env setup"}
              </span>
            );
          })}
        </div>
      )}

      {banner && (
        <div
          role="status"
          className={`flex items-center justify-between rounded-lg border px-4 py-2.5 text-sm ${
            banner.kind === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {query.isLoading && <p className="text-sm text-muted-foreground">Loading admins and subscriptions…</p>}
      {query.error && (
        <p role="alert" className="text-sm text-destructive">
          {(query.error as Error).message}
        </p>
      )}

      {data && (
        <>
          {/* Section 1: Admins Directory */}
          <section className="space-y-4 rounded-xl border bg-card p-4">
            <div>
              <h2 className="font-display text-xl font-semibold">Admins</h2>
              <p className="text-sm text-muted-foreground">
                Add admin profiles with their contact channels. Fill whichever channels are ready now; you can add others anytime.
              </p>
            </div>

            <form onSubmit={handleSaveAdmin} className="space-y-3 rounded-lg border bg-background/50 p-3">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="grid gap-1 text-xs">
                  <span className="font-medium text-muted-foreground">Admin Name *</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rama / Infra Ops"
                    className="h-9 rounded-md border bg-background px-3 text-sm"
                  />
                </label>
                <label className="grid gap-1 text-xs">
                  <span className="font-medium text-muted-foreground">Email</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="rama@therama.dev"
                    className="h-9 rounded-md border bg-background px-3 text-sm"
                  />
                </label>
                <label className="grid gap-1 text-xs">
                  <span className="font-medium text-muted-foreground">Telegram User ID</span>
                  <input
                    type="text"
                    value={telegram}
                    onChange={(e) => setTelegram(e.target.value)}
                    placeholder="123456789"
                    className="h-9 rounded-md border bg-background px-3 text-sm"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                {editingId && (
                  <Button type="button" variant="outline" size="sm" onClick={resetForm}>
                    Cancel
                  </Button>
                )}
                <Button type="submit" size="sm" disabled={saveAdminMutation.isPending}>
                  {editingId ? "Update Admin" : "+ Add Admin"}
                </Button>
              </div>
            </form>

            {admins.length === 0 ? (
              <p className="text-sm text-muted-foreground">No admins configured yet. Add one above to start assigning reports.</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {admins.map((admin) => (
                  <div
                    key={admin.id}
                    className={`rounded-lg border bg-background/40 p-3 space-y-2 ${admin.active ? "" : "opacity-65"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{admin.name}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs ${
                            admin.active
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {admin.active ? "Active" : "Paused"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button type="button" size="sm" variant="outline" onClick={() => startEdit(admin)}>
                          Edit
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => toggleAdminActiveMutation.mutate({ id: admin.id, active: !admin.active })}
                        >
                          {admin.active ? "Pause" : "Enable"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() => deleteAdminMutation.mutate(admin.id)}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                    <div className="divide-y text-xs">
                      {ADMIN_CHANNELS.map((ch) => {
                        const val = admin[ch.id];
                        return (
                          <div key={ch.id} className="flex items-center justify-between py-1">
                            <span className="text-muted-foreground">{ch.label}</span>
                            <span className={`font-mono ${val ? "" : "text-muted-foreground opacity-50"}`}>
                              {val || "Not set"}
                            </span>
                          </div>
                        );
                      })}
                      <div className="flex items-center justify-between py-1">
                        <span className="text-muted-foreground">Slack (Org)</span>
                        <span className="font-mono text-muted-foreground">
                          {data.channelsConfigured.slack ? "Default org channel (read-only)" : "Not configured"}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Section 2: Subscriptions (Select Admins & Channels per Report/Outage) */}
          <section className="space-y-3">
            <div>
              <h2 className="font-display text-xl font-semibold">Subscriptions</h2>
              <p className="text-sm text-muted-foreground">
                Turn reports or outage alerts on/off and select which Admins &amp; channels receive each one.
              </p>
            </div>
            <div className="space-y-3">
              {items.map((item) => {
                const isOutage = item.category === "outage_alert";
                const minMinutes = Number(item.config?.minOutageMinutes ?? 15);
                return (
                  <div
                    key={item.key}
                    className={`space-y-3 rounded-xl border bg-card p-4 ${item.enabled ? "" : "opacity-70"}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-medium">{item.name}</h3>
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                              isOutage ? "bg-destructive/15 text-destructive" : "bg-primary/15 text-primary"
                            }`}
                          >
                            {item.category === "quality_alert" ? "CI Alerts" : isOutage ? "Outage Alert" : "Scrape Report"}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">{item.description}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {isOutage && (
                          <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                            Threshold:
                            <input
                              type="number"
                              min={1}
                              max={1440}
                              defaultValue={minMinutes}
                              onBlur={(e) => {
                                const val = Math.max(1, Math.floor(Number(e.target.value) || 15));
                                if (val !== minMinutes) {
                                  toggleItemMutation.mutate({ key: item.key, config: { minOutageMinutes: val } });
                                }
                              }}
                              className="h-7 w-16 rounded border bg-background px-2 text-xs text-foreground"
                            />
                            min
                          </label>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={testMutation.isPending}
                          onClick={() => testMutation.mutate(item.key)}
                        >
                          Send Test
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={item.enabled ? "default" : "outline"}
                          disabled={toggleItemMutation.isPending}
                          onClick={() => toggleItemMutation.mutate({ key: item.key, enabled: !item.enabled })}
                        >
                          {item.enabled ? "ON" : "OFF"}
                        </Button>
                      </div>
                    </div>

                    <div className="divide-y border-t pt-2">
                      <div className="flex flex-col justify-between gap-2 py-2 sm:flex-row sm:items-center">
                        <span className="text-xs font-medium">
                          Org Slack Channel{" "}
                          <span className="font-normal text-muted-foreground">(read-only · default for all)</span>
                        </span>
                        <label
                          className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs ${
                            !data.channelsConfigured.slack
                              ? "cursor-not-allowed opacity-40"
                              : item.config?.slackEnabled !== false
                                ? "cursor-pointer border-primary/50 bg-primary/10"
                                : "cursor-pointer opacity-75"
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={!data.channelsConfigured.slack || toggleItemMutation.isPending}
                            checked={data.channelsConfigured.slack && item.config?.slackEnabled !== false}
                            onChange={(e) =>
                              toggleItemMutation.mutate({
                                key: item.key,
                                config: { slackEnabled: e.target.checked },
                              })
                            }
                          />
                          <span>Slack</span>
                        </label>
                      </div>
                      {admins.map((admin) => (
                        <div
                          key={admin.id}
                          className="flex flex-col justify-between gap-2 py-2 sm:flex-row sm:items-center"
                        >
                          <span className="text-xs font-medium">
                            {admin.name}
                            {!admin.active && <span className="ml-1 text-muted-foreground">(Paused)</span>}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {ADMIN_CHANNELS.map((ch) => {
                              const hasTarget = Boolean(admin[ch.id]);
                              const checked = isAssigned(item.key, admin.id, ch.id);
                              return (
                                <label
                                  key={ch.id}
                                  className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs ${
                                    !hasTarget
                                      ? "cursor-not-allowed opacity-35"
                                      : checked
                                        ? "cursor-pointer border-primary/50 bg-primary/10"
                                        : "cursor-pointer opacity-75"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={!hasTarget || toggleAssignmentMutation.isPending}
                                    onChange={(e) =>
                                      toggleAssignmentMutation.mutate({
                                        subscriptionKey: item.key,
                                        adminId: admin.id,
                                        channel: ch.id,
                                        enabled: e.target.checked,
                                      })
                                    }
                                  />
                                  <span>{ch.label}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 3: Recent Dispatches */}
          <section className="space-y-3 rounded-xl border bg-card p-4">
            <div>
              <h2 className="font-display text-xl font-semibold">Recent Dispatches</h2>
              <p className="text-sm text-muted-foreground">Last 50 deliveries across Email, Telegram, and Slack.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[44rem] text-left text-xs [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
                <thead className="border-b text-muted-foreground">
                  <tr>
                    <th>Time (IST)</th>
                    <th>Channel</th>
                    <th>Key</th>
                    <th>Subject</th>
                    <th>Recipients</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {dispatches.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center text-muted-foreground">
                        No dispatches recorded yet.
                      </td>
                    </tr>
                  ) : (
                    dispatches.map((d) => (
                      <tr key={d.id}>
                        <td className="whitespace-nowrap text-muted-foreground">{historyTime(d.createdAt)}</td>
                        <td className="uppercase font-medium">{d.channel}</td>
                        <td className="font-mono">{d.subscriptionKey}</td>
                        <td>{d.subject}</td>
                        <td>
                          {d.sentCount}/{d.recipientCount}
                        </td>
                        <td>
                          <span
                            className={`rounded-full px-2 py-0.5 font-medium ${
                              d.status === "sent"
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : d.status === "skipped"
                                  ? "bg-muted text-muted-foreground"
                                  : "bg-destructive/15 text-destructive"
                            }`}
                          >
                            {d.status}
                          </span>
                          {d.error && <div className="mt-0.5 text-destructive">{d.error}</div>}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
