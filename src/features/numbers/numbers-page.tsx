"use client";

import { CheckIcon, ClockIcon, InboxIcon, Loader2Icon, SmartphoneIcon, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PageGuard } from "@/components/layout/page-guard";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { ApiError, describeApiError } from "@/lib/api";
import { useCurrentUser } from "@/lib/auth/auth-provider";
import { actionErrorMessage } from "@/features/inbox/errors";
import { formatListTime, formatMessageTime, isSameDay } from "@/features/inbox/format";
import { cn } from "@/lib/utils";

import { ConnectNumber } from "./connect-number";
import { describeEvent, percent, statusLabel, tierLabel, timeConnected } from "./format";
import { useHealthEvents, useInstances, useNumbersRealtime, useSetSending, type InstanceHealth } from "./hooks";

function Kpi({ icon: Icon, iconClass, label, value }: { icon: LucideIcon; iconClass: string; label: string; value: number }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-card p-5">
      <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-full", iconClass)}>
        <Icon className="size-5" aria-hidden />
      </span>
      <div>
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="font-heading text-3xl font-semibold">{value.toLocaleString("pt-BR")}</p>
      </div>
    </div>
  );
}

function SendingButton({ instance }: { instance: InstanceHealth }) {
  const setSending = useSetSending();
  const paused = instance.healthStatus === "paused" || Boolean(instance.sendingPausedUntil);
  const action = paused ? "resume" : "pause";
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={setSending.isPending}
      aria-label={`${paused ? "Retomar" : "Pausar"} ${instance.label ?? instance.phone ?? "número"}`}
      onClick={() =>
        setSending.mutate(
          { id: instance.id, action },
          {
            onSuccess: () => toast.success(paused ? "Envio retomado." : "Envio pausado até retomar."),
            onError: (error) => toast.error("Não foi possível alterar o envio", { description: actionErrorMessage(error) }),
          },
        )
      }
    >
      {setSending.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
      {paused ? "Retomar" : "Pausar"}
    </Button>
  );
}

function NumbersTable({
  items,
  isAdmin,
  onShowEvents,
}: {
  items: InstanceHealth[];
  isAdmin: boolean;
  onShowEvents: (id: string) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border bg-card">
      <table className="w-full min-w-[900px] text-sm">
        <thead className="border-b text-left text-xs tracking-wide text-muted-foreground uppercase">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">Número</th>
            <th scope="col" className="px-4 py-3 font-medium">Status</th>
            <th scope="col" className="px-4 py-3 font-medium">No gateway</th>
            <th scope="col" className="px-4 py-3 font-medium">Novas conversas hoje</th>
            <th scope="col" className="px-4 py-3 font-medium">Sem resposta 24 h</th>
            <th scope="col" className="px-4 py-3 font-medium">Opt-out 24 h</th>
            <th scope="col" className="px-4 py-3 font-medium">Ação</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const status = statusLabel(item);
            const reserve = item.healthStatus === "reserve";
            const cap = item.ramp.maxNewConversationsPerDay;
            const usage = cap > 0 ? Math.min(item.newConversationsToday / cap, 1) : 0;
            return (
              <tr key={item.id} className="border-b last:border-b-0">
                <td className="px-4 py-3">
                  <p className="font-semibold">{item.label ?? "Sem nome"}</p>
                  {item.phone ? <p className="text-xs text-muted-foreground">{item.phone}</p> : null}
                </td>
                <td className="px-4 py-3">
                  <span className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold", status.className)}>
                    <span className="size-1.5 rounded-full bg-current" aria-hidden />
                    {status.label}
                  </span>
                </td>
                <td className="px-4 py-3">{reserve ? "—" : timeConnected(item.daysConnected)}</td>
                <td className="px-4 py-3">
                  {reserve ? (
                    <span className="text-muted-foreground">Fora do gateway</span>
                  ) : (
                    <div className="w-44">
                      <p>
                        {item.newConversationsToday} / {cap}
                      </p>
                      <div
                        className="mt-1 h-1.5 rounded-full bg-muted"
                        role="meter"
                        aria-label={`Novas conversas hoje: ${item.newConversationsToday} de ${cap}`}
                        aria-valuemin={0}
                        aria-valuemax={cap}
                        aria-valuenow={item.newConversationsToday}
                      >
                        <div
                          className={cn("h-full rounded-full", item.healthStatus === "braked" ? "bg-amber-600" : "bg-primary")}
                          style={{ width: `${usage * 100}%` }}
                        />
                      </div>
                    </div>
                  )}
                </td>
                <td className={cn("px-4 py-3", item.recentAlerts && item.healthStatus === "braked" && "font-semibold text-warning")}>
                  {reserve ? "—" : percent(item.unansweredRate24h)}
                </td>
                <td className="px-4 py-3">{reserve ? "—" : percent(item.optOutRate24h)}</td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    {item.recentAlerts ? (
                      <Button size="sm" variant="outline" onClick={() => onShowEvents(item.id)}>
                        Ver eventos
                      </Button>
                    ) : null}
                    {isAdmin && !reserve ? <SendingButton instance={item} /> : null}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function GuardEvents({
  instanceId,
  labels,
  onClear,
}: {
  instanceId: string | null;
  labels: Map<string, string>;
  onClear: () => void;
}) {
  const events = useHealthEvents(instanceId);
  const now = new Date().toISOString();
  return (
    <section aria-labelledby="guard-heading" className="rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 id="guard-heading" className="flex-1 font-sans text-[17px] font-semibold">
          Eventos do Number Guard
          {instanceId ? <span className="font-normal text-muted-foreground"> · {labels.get(instanceId) ?? "número"}</span> : null}
        </h2>
        {instanceId ? (
          <Button size="sm" variant="ghost" onClick={onClear}>
            Ver todos
          </Button>
        ) : null}
        <span className="text-xs text-muted-foreground">últimas 24 h</span>
      </div>
      {events.isPending ? (
        <LoadingState rows={3} />
      ) : events.isError ? (
        <ErrorState description={describeApiError(events.error)} onRetry={() => void events.refetch()} />
      ) : events.data.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Nenhum evento nas últimas 24 horas.</p>
      ) : (
        <ol className="mt-2 divide-y">
          {events.data.map((event) => {
            const { text, action } = describeEvent(event);
            return (
              <li key={event.id} className="flex gap-4 py-3 text-sm">
                <time dateTime={event.createdAt} className="w-14 shrink-0 text-xs text-muted-foreground">
                  {isSameDay(event.createdAt, now) ? formatMessageTime(event.createdAt) : formatListTime(event.createdAt)}
                </time>
                <div>
                  <p>
                    <strong>{event.instanceLabel ?? labels.get(event.instanceId) ?? "Número"}</strong> · {text}
                  </p>
                  {action ? <p className={cn("text-[13px]", action.className)}>{action.text}</p> : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function RampTable({ tiers }: { tiers: { fromDay: number; maxNewConversationsPerDay: number; maxMessagesPerMinute: number }[] }) {
  const sorted = [...tiers].sort((a, b) => a.fromDay - b.fromDay);
  return (
    <section aria-labelledby="ramp-heading" className="rounded-2xl border bg-card p-5">
      <h2 id="ramp-heading" className="font-sans text-[17px] font-semibold">
        Rampa de volume
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Teto de cada número conforme o tempo no gateway. O Number Guard só reduz, nunca aumenta.
      </p>
      <table className="mt-3 w-full text-sm">
        <thead className="border-b text-left text-xs tracking-wide text-muted-foreground uppercase">
          <tr>
            <th scope="col" className="py-2 font-medium">Tempo</th>
            <th scope="col" className="py-2 text-right font-medium">Conversas/dia</th>
            <th scope="col" className="py-2 text-right font-medium">Msg/min</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((tier, index) => (
            <tr key={tier.fromDay} className="border-b last:border-b-0">
              <td className="py-2.5">{tierLabel(tier.fromDay, sorted[index + 1]?.fromDay)}</td>
              <td className="py-2.5 text-right">{tier.maxNewConversationsPerDay}</td>
              <td className="py-2.5 text-right">{tier.maxMessagesPerMinute}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function PauseAll({ items }: { items: InstanceHealth[] }) {
  const setSending = useSetSending();
  const [busy, setBusy] = useState(false);
  const active = items.filter((item) => item.healthStatus !== "reserve" && item.healthStatus !== "paused");
  return (
    <Button
      variant="outline"
      disabled={busy || active.length === 0}
      onClick={async () => {
        setBusy(true);
        const results = await Promise.allSettled(active.map((item) => setSending.mutateAsync({ id: item.id, action: "pause" })));
        setBusy(false);
        const failed = results.filter((result) => result.status === "rejected").length;
        if (failed) toast.error(`${failed} número(s) não foram pausados.`);
        else toast.success("Todos os números foram pausados.");
      }}
    >
      {busy ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
      Pausar todos
    </Button>
  );
}

function NumbersScreen() {
  const user = useCurrentUser();
  const isAdmin = user.role === "admin";
  const instances = useInstances();
  const [eventsFor, setEventsFor] = useState<string | null>(null);
  useNumbersRealtime();

  const header = (
    <div className="flex flex-wrap items-start gap-3">
      <div className="flex-1">
        <h1 className="text-[28px] font-semibold">Números WhatsApp</h1>
        <p className="text-sm text-muted-foreground">Gateway próprio · Number Guard verifica cada número a cada hora</p>
      </div>
      {isAdmin && instances.data ? <PauseAll items={instances.data.items} /> : null}
      {isAdmin ? <ConnectNumber /> : null}
    </div>
  );

  if (instances.isPending) {
    return (
      <div className="space-y-6">
        {header}
        <LoadingState rows={6} />
      </div>
    );
  }
  if (instances.isError) {
    const down = instances.error instanceof ApiError && instances.error.status === 503;
    return (
      <div className="space-y-6">
        {header}
        <ErrorState
          title={down ? "Gateway indisponível" : undefined}
          description={down ? "Não foi possível falar com o gateway do WhatsApp. Tente de novo em instantes." : describeApiError(instances.error)}
          onRetry={() => void instances.refetch()}
        />
      </div>
    );
  }

  const { items, summary } = instances.data;
  const labels = new Map(items.map((item) => [item.id, item.label ?? item.phone ?? "Número"]));
  return (
    <div className="space-y-6">
      {header}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={SmartphoneIcon} iconClass="bg-accent text-primary" label="Números ativos" value={summary.connected} />
        <Kpi icon={CheckIcon} iconClass="bg-warning-soft text-amber-600" label="Reservas aquecidas" value={summary.reserves} />
        <Kpi icon={ClockIcon} iconClass="bg-red-100 text-red-600" label="Pausas do Guard em 90 dias" value={summary.pausedByGuard90d} />
        <Kpi icon={InboxIcon} iconClass="bg-ai-soft text-ai" label="Mensagens enviadas hoje" value={summary.messagesSentToday} />
      </div>
      {items.length === 0 ? (
        <EmptyState icon={SmartphoneIcon} title="Nenhum número" description="Os números conectados ao gateway aparecem aqui." />
      ) : (
        <NumbersTable items={items} isAdmin={isAdmin} onShowEvents={setEventsFor} />
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <GuardEvents instanceId={eventsFor} labels={labels} onClear={() => setEventsFor(null)} />
        <RampTable tiers={summary.rampTiers} />
      </div>
    </div>
  );
}

export function NumbersPage() {
  return (
    <PageGuard>
      <NumbersScreen />
    </PageGuard>
  );
}
