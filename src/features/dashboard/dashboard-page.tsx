"use client";

import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3Icon,
  BellRingIcon,
  BotIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CheckCircle2Icon,
  ClockIcon,
  HeartPulseIcon,
  MessageSquareIcon,
  SparklesIcon,
  StethoscopeIcon,
  UserPlusIcon,
  UserRoundPlusIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { PageGuard } from "@/components/layout/page-guard";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { api, describeApiError, unwrap } from "@/lib/api";
import { useCurrentUser } from "@/lib/auth/auth-provider";
import { actionErrorMessage } from "@/features/inbox/errors";
import { formatListTime } from "@/features/inbox/format";
import { cn } from "@/lib/utils";

import { APPOINTMENT_STATUS_LABELS, APPOINTMENT_TYPE_LABELS, AppointmentStatusActions } from "@/features/agenda/appointment-actions";
import { SPECIALTY_LABELS } from "@/features/clinical/clinical-labels";
import { clinicalKeys } from "@/features/clinical/query-keys";

const card = "rounded-2xl border bg-card p-5 shadow-xs";
const pill = "rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground";

const STATUS_CLASS: Record<string, string> = {
  scheduled: "bg-amber-500/10 text-amber-800",
  confirmed: "bg-sky-500/10 text-sky-700",
  attended: "bg-emerald-500/10 text-emerald-700",
  cancelled: "bg-muted text-muted-foreground",
  no_show: "bg-destructive/10 text-destructive",
};

function initials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "P";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function firstNameOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.find((part) => !/^(dr|dra|enf|nutri)\.?$/i.test(part)) ?? parts[0] ?? name;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function localDayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function KpiCard({
  icon: Icon,
  iconClass,
  label,
  value,
  hint,
}: {
  icon: LucideIcon;
  iconClass: string;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className={cn("flex items-start gap-3 rounded-2xl border bg-card p-4 shadow-xs transition-shadow hover:shadow-md")}>
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", iconClass)} aria-hidden>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="font-heading text-2xl font-semibold leading-tight tabular-nums">{value}</p>
        {hint ? <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p> : null}
      </div>
    </div>
  );
}

interface AgendaRow {
  id: string;
  scheduledAt: string;
  patientName: string;
  typeLabel: string;
  durationLabel: string | null;
  detail: string | null;
  professionalName: string | null;
  status: string;
}

function DashboardContent() {
  const me = useCurrentUser();
  const qc = useQueryClient();
  const role = me.role;
  const isReception = role === "admin" || role === "manager" || role === "agent";
  const isClinical = role === "doctor" || role === "admin";
  const isManager = role === "admin" || role === "manager";
  const isDoctor = role === "doctor";

  const [now] = useState(() => new Date());
  const [range] = useState(() => {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    end.setMilliseconds(-1);
    return { from: start.toISOString(), to: end.toISOString(), startMs: start.getTime(), endMs: end.getTime(), key: localDayKey(start) };
  });

  const hour = now.getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const dateLabel = capitalize(now.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" }));

  // Reception/management uses the commercial agenda endpoint. Doctors never call it.
  const appointments = useQuery({
    queryKey: ["dashboard", "appointments", range.key],
    queryFn: ({ signal }) =>
      unwrap(api.GET("/v1/appointments", { params: { query: { from: range.from, to: range.to } }, signal })),
    enabled: isReception,
  });

  // Doctor's day agenda is derived from the clinical patients' timelines (type = appointment).
  const clinicalPatients = useQuery({
    queryKey: ["dashboard", "clinical-patients"],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients", { signal })),
    enabled: isDoctor,
  });
  const patientItems = clinicalPatients.data?.items ?? [];
  const timelineQueries = useQueries({
    queries: isDoctor
      ? patientItems.map((patient) => ({
          queryKey: clinicalKeys.timeline(patient.id),
          queryFn: ({ signal }: { signal: AbortSignal }) =>
            unwrap(api.GET("/v1/clinical/patients/{patientContactId}/timeline", { params: { path: { patientContactId: patient.id } }, signal })),
        }))
      : [],
  });

  const receptionAgenda: AgendaRow[] = (appointments.data?.items ?? [])
    .filter((a) => {
      const at = new Date(a.scheduledAt).getTime();
      return at >= range.startMs && at <= range.endMs;
    })
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
    .map((a) => ({
      id: a.id,
      scheduledAt: a.scheduledAt,
      patientName: a.contactName ?? "Paciente",
      typeLabel: APPOINTMENT_TYPE_LABELS[a.type] ?? a.type,
      durationLabel: `${a.durationMinutes} min`,
      detail: a.specialty,
      professionalName: a.doctorName ?? null,
      status: a.status,
    }));

  const doctorAgenda: AgendaRow[] = timelineQueries
    .flatMap((query, index) => {
      const patientName = patientItems[index]?.name ?? "Paciente";
      return (query.data?.items ?? [])
        .filter((event) => {
          if (event.type !== "appointment") return false;
          const at = new Date(event.at).getTime();
          return at >= range.startMs && at <= range.endMs;
        })
        .map((event) => ({
          id: event.id,
          scheduledAt: event.at,
          patientName,
          typeLabel: event.title,
          durationLabel: event.detail?.match(/\d+ min/)?.[0] ?? null,
          detail: event.detail?.replace(/\s*·?\s*\d+ min/, "") || null,
          professionalName: event.professional,
          status: event.status ?? "scheduled",
        }));
    })
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));

  const todayAgenda = isReception ? receptionAgenda : doctorAgenda;
  const agendaPending = isReception ? appointments.isPending : clinicalPatients.isPending || timelineQueries.some((q) => q.isPending);
  const agendaError = isReception ? appointments.error : (clinicalPatients.error ?? timelineQueries.find((q) => q.error)?.error ?? null);
  const retryAgenda = () => {
    if (isReception) void appointments.refetch();
    else {
      void clinicalPatients.refetch();
      for (const query of timelineQueries) void query.refetch();
    }
  };

  const activeToday = todayAgenda.filter((a) => a.status !== "cancelled");
  const confirmedCount = activeToday.filter((a) => a.status === "confirmed").length;
  const waitingCount = activeToday.filter((a) => a.status === "scheduled").length;

  const clinicalAlerts = useQuery({
    queryKey: ["dashboard", "clinical-alerts"],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/check-in-alerts", { signal })),
    enabled: isClinical,
  });
  const adminAlerts = useQuery({
    queryKey: ["dashboard", "admin-alerts"],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/check-in-alerts", { signal })),
    enabled: isReception,
  });
  const threads = useQuery({
    queryKey: ["dashboard", "threads"],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/team-chat/threads", { signal })),
  });
  const registrations = useQuery({
    queryKey: ["dashboard", "registrations"],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/professional-registrations", { params: { query: { status: "pending" } }, signal })),
    enabled: isManager,
  });

  const handleClinicalAlert = useMutation({
    mutationFn: (id: string) => unwrap(api.POST("/v1/clinical/check-in-alerts/{id}/handle", { params: { path: { id } } })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      void qc.invalidateQueries({ queryKey: ["clinical"] });
      toast.success("Alerta clínico marcado como tratado.");
    },
    onError: (e) => toast.error("Não foi possível atualizar o alerta", { description: actionErrorMessage(e) }),
  });
  const handleAdminAlert = useMutation({
    mutationFn: (id: string) => unwrap(api.POST("/v1/check-in-alerts/{id}/handle", { params: { path: { id } } })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      void qc.invalidateQueries({ queryKey: ["agenda"] });
      toast.success("Alerta administrativo resolvido.");
    },
    onError: (e) => toast.error("Não foi possível resolver o alerta", { description: actionErrorMessage(e) }),
  });
  const approveRegistration = useMutation({
    mutationFn: (id: string) => unwrap(api.POST("/v1/professional-registrations/{id}/approve", { params: { path: { id } } })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      void qc.invalidateQueries({ queryKey: ["users"] });
      toast.success("Cadastro liberado: o profissional já pode entrar com o e-mail e a senha do cadastro.");
    },
    onError: (e) => toast.error("Não foi possível liberar o cadastro", { description: actionErrorMessage(e) }),
  });

  const clinicalAlertItems = (clinicalAlerts.data?.items ?? []).filter((alert) => !alert.handledAt);
  const adminAlertItems = (adminAlerts.data?.items ?? []).filter((alert) => !alert.handledAt);
  const threadItems = threads.data?.items ?? [];
  const registrationItems = registrations.data?.items ?? [];

  const shortcuts = [
    { href: "/patients", label: "Novo paciente", icon: UserPlusIcon, iconClass: "bg-primary/10 text-primary", visible: true },
    { href: "/agenda", label: "Agenda", icon: CalendarDaysIcon, iconClass: "bg-sky-500/10 text-sky-700", visible: isReception },
    { href: "/ai-chat", label: "Assistente IA", icon: BotIcon, iconClass: "bg-ai-soft text-ai", visible: isManager },
    { href: "/reports", label: "Relatórios", icon: BarChart3Icon, iconClass: "bg-emerald-500/10 text-emerald-700", visible: isManager },
    { href: "/clinical", label: "Consultório", icon: StethoscopeIcon, iconClass: "bg-violet-500/10 text-violet-700", visible: isClinical },
    { href: "/messages", label: "Mensagens", icon: MessageSquareIcon, iconClass: "bg-amber-500/10 text-amber-700", visible: true },
  ].filter((shortcut) => shortcut.visible);

  const valueOrDash = (pending: boolean, error: boolean, value: number) => (pending ? "…" : error ? "—" : String(value));

  return (
    <div className="space-y-6">
      <section aria-labelledby="dashboard-greeting" className="relative overflow-hidden rounded-2xl border bg-card p-5 shadow-xs sm:p-6">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-r from-primary/10 via-ai-soft to-transparent" aria-hidden />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Painel do dia · {dateLabel}</p>
            <h1 id="dashboard-greeting" className="mt-1 font-heading text-2xl font-semibold sm:text-3xl">
              {greeting}, {firstNameOf(me.name)}
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              {isDoctor
                ? "Veja a agenda clínica de hoje, alertas dos check-ins e mensagens recentes dos pacientes."
                : "Acompanhe a agenda de hoje, alertas, mensagens de pacientes e cadastros pendentes da clínica."}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl border bg-card/80 px-3 py-2 text-xs font-medium text-muted-foreground">
            <CalendarDaysIcon className="size-4 text-primary" aria-hidden />
            <span className="capitalize">{dateLabel}</span>
          </div>
        </div>
      </section>

      <section aria-label="Indicadores de hoje" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <KpiCard
          icon={CalendarDaysIcon}
          iconClass="bg-sky-500/10 text-sky-700"
          label="Consultas hoje"
          value={valueOrDash(agendaPending, Boolean(agendaError), activeToday.length)}
          hint="Na agenda de hoje"
        />
        <KpiCard
          icon={CheckCircle2Icon}
          iconClass="bg-emerald-500/10 text-emerald-700"
          label="Confirmadas"
          value={valueOrDash(agendaPending, Boolean(agendaError), confirmedCount)}
          hint="Presenças já confirmadas"
        />
        <KpiCard
          icon={ClockIcon}
          iconClass="bg-amber-500/10 text-amber-700"
          label="Aguardando atendimento"
          value={valueOrDash(agendaPending, Boolean(agendaError), waitingCount)}
          hint="Ainda sem confirmação"
        />
        {isClinical ? (
          <KpiCard
            icon={HeartPulseIcon}
            iconClass="bg-rose-500/10 text-rose-700"
            label="Alertas clínicos abertos"
            value={valueOrDash(clinicalAlerts.isPending, clinicalAlerts.isError, clinicalAlertItems.length)}
            hint="Check-ins pedindo atenção"
          />
        ) : null}
        {isReception ? (
          <KpiCard
            icon={BellRingIcon}
            iconClass="bg-orange-500/10 text-orange-700"
            label="Alertas administrativos"
            value={valueOrDash(adminAlerts.isPending, adminAlerts.isError, adminAlertItems.length)}
            hint="Pedidos administrativos abertos"
          />
        ) : null}
        <KpiCard
          icon={MessageSquareIcon}
          iconClass="bg-violet-500/10 text-violet-700"
          label="Mensagens de pacientes"
          value={valueOrDash(threads.isPending, threads.isError, threadItems.length)}
          hint="Conversas recentes com a equipe"
        />
        {isManager ? (
          <KpiCard
            icon={UserRoundPlusIcon}
            iconClass="bg-teal-500/10 text-teal-700"
            label="Cadastros pendentes"
            value={valueOrDash(registrations.isPending, registrations.isError, registrationItems.length)}
            hint="Profissionais aguardando liberação"
          />
        ) : null}
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <section aria-labelledby="today-agenda-heading" className={card}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary" aria-hidden>
                <CalendarClockIcon className="size-5" />
              </span>
              <div>
                <h2 id="today-agenda-heading" className="font-sans text-[15px] font-semibold">
                  Agenda de hoje
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {isReception ? "Consultas de hoje em ordem de horário, com ações rápidas de status." : "Consultas de hoje dos seus pacientes, em ordem de horário (somente leitura)."}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {!agendaPending && !agendaError ? <span className={pill}>{activeToday.length} hoje</span> : null}
              {isReception ? (
                <Button asChild size="sm" variant="outline">
                  <Link href="/agenda">Abrir Agenda</Link>
                </Button>
              ) : (
                <Button asChild size="sm" variant="outline">
                  <Link href="/clinical">Abrir Consultório</Link>
                </Button>
              )}
            </div>
          </div>

          {agendaPending ? (
            <div className="mt-4">
              <LoadingState rows={3} />
            </div>
          ) : agendaError ? (
            <div className="mt-4">
              <ErrorState description={describeApiError(agendaError)} onRetry={retryAgenda} />
            </div>
          ) : activeToday.length === 0 ? (
            <EmptyState
              icon={CalendarClockIcon}
              title="Nenhuma consulta hoje"
              description={
                isReception
                  ? "A agenda de hoje está livre. Agende um paciente ou consulte os próximos dias."
                  : "Nenhuma consulta dos seus pacientes está marcada para hoje."
              }
              action={
                isReception ? (
                  <Button asChild size="sm">
                    <Link href="/agenda">Abrir Agenda</Link>
                  </Button>
                ) : (
                  <Button asChild size="sm">
                    <Link href="/clinical">Abrir Consultório</Link>
                  </Button>
                )
              }
              className="mt-4 rounded-xl bg-muted/20"
            />
          ) : (
            <ul className="mt-4 space-y-2">
              {activeToday.map((item) => (
                <li key={item.id} className={cn("flex flex-wrap items-center gap-3 rounded-xl border p-3", item.status === "cancelled" && "opacity-70")}>
                  <span className="flex w-16 shrink-0 flex-col items-center rounded-lg bg-primary/10 px-2 py-1.5 text-primary">
                    <span className="font-heading text-base font-semibold leading-none tabular-nums">
                      {new Date(item.scheduledAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                    {item.durationLabel ? <span className="mt-0.5 text-[10px] font-medium text-primary/80">{item.durationLabel}</span> : null}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{item.patientName}</p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {[item.typeLabel, item.professionalName, item.detail].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <span className={cn("rounded-md px-2 py-0.5 text-xs font-medium", STATUS_CLASS[item.status] ?? "bg-muted text-muted-foreground")}>
                    {APPOINTMENT_STATUS_LABELS[item.status] ?? item.status}
                  </span>
                  {isReception ? (
                    <div className="w-full border-t pt-2 sm:w-auto sm:border-t-0 sm:pt-0">
                      <AppointmentStatusActions appointmentId={item.id} status={item.status} />
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-4">
          {isClinical ? (
            <section aria-labelledby="clinical-alerts-heading" className={card}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-700" aria-hidden>
                    <HeartPulseIcon className="size-5" />
                  </span>
                  <div>
                    <h2 id="clinical-alerts-heading" className="font-sans text-[15px] font-semibold">
                      Alertas clínicos
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">Check-ins semanais que pedem atenção médica.</p>
                  </div>
                </div>
                {!clinicalAlerts.isPending && !clinicalAlerts.isError ? <span className={pill}>{clinicalAlertItems.length}</span> : null}
              </div>
              <div className="mt-4">
                {clinicalAlerts.isPending ? (
                  <LoadingState rows={1} />
                ) : clinicalAlerts.isError ? (
                  <ErrorState description={describeApiError(clinicalAlerts.error)} onRetry={() => void clinicalAlerts.refetch()} className="py-6" />
                ) : clinicalAlertItems.length === 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed bg-muted/20 px-3 py-3">
                    <div className="flex items-start gap-2">
                      <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
                      <div>
                        <p className="text-sm font-medium">Nenhum alerta clínico aberto</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">Todos os check-ins clínicos foram tratados.</p>
                      </div>
                    </div>
                    <Button asChild size="xs" variant="outline">
                      <Link href="/clinical">Abrir Consultório</Link>
                    </Button>
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {clinicalAlertItems.slice(0, 5).map((alert) => (
                      <li key={alert.id} className="rounded-xl border p-3 text-sm">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium">{alert.contactName ?? "Paciente"}</p>
                            <p className="text-xs text-muted-foreground">
                              Semana de {new Date(alert.weekStart).toLocaleDateString("pt-BR")} · Energia {alert.energy}/5 · Estresse {alert.stress}/5
                            </p>
                          </div>
                          <Button
                            size="xs"
                            variant="outline"
                            onClick={() => handleClinicalAlert.mutate(alert.id)}
                            disabled={handleClinicalAlert.isPending}
                          >
                            Marcar como tratado
                          </Button>
                        </div>
                        {alert.notes ? <p className="mt-1.5 text-xs text-muted-foreground">{alert.notes}</p> : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ) : null}

          {isReception ? (
            <section aria-labelledby="admin-alerts-heading" className={card}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/10 text-orange-700" aria-hidden>
                    <BellRingIcon className="size-5" />
                  </span>
                  <div>
                    <h2 id="admin-alerts-heading" className="font-sans text-[15px] font-semibold">
                      Alertas administrativos
                    </h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">Pedidos administrativos dos check-ins encaminhados à recepção.</p>
                  </div>
                </div>
                {!adminAlerts.isPending && !adminAlerts.isError ? <span className={pill}>{adminAlertItems.length}</span> : null}
              </div>
              <div className="mt-4">
                {adminAlerts.isPending ? (
                  <LoadingState rows={1} />
                ) : adminAlerts.isError ? (
                  <ErrorState description={describeApiError(adminAlerts.error)} onRetry={() => void adminAlerts.refetch()} className="py-6" />
                ) : adminAlertItems.length === 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed bg-muted/20 px-3 py-3">
                    <div className="flex items-start gap-2">
                      <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
                      <div>
                        <p className="text-sm font-medium">Nenhum alerta administrativo pendente</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">Pedidos de remarcação e avisos já foram resolvidos.</p>
                      </div>
                    </div>
                    <Button asChild size="xs" variant="outline">
                      <Link href="/agenda">Abrir Agenda</Link>
                    </Button>
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {adminAlertItems.slice(0, 5).map((alert) => (
                      <li key={alert.id} className="rounded-xl border p-3 text-sm">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium">{alert.contactName ?? "Paciente"}</p>
                            <p className="text-xs text-muted-foreground">Semana de {new Date(alert.weekStart).toLocaleDateString("pt-BR")}</p>
                          </div>
                          <Button size="xs" variant="outline" onClick={() => handleAdminAlert.mutate(alert.id)} disabled={handleAdminAlert.isPending}>
                            Resolver
                          </Button>
                        </div>
                        {alert.notes ? <p className="mt-1.5 text-xs text-muted-foreground">{alert.notes}</p> : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ) : null}
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section aria-labelledby="patient-messages-heading" className={cn(card, !isManager && "lg:col-span-2")}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-700" aria-hidden>
                <MessageSquareIcon className="size-5" />
              </span>
              <div>
                <h2 id="patient-messages-heading" className="font-sans text-[15px] font-semibold">
                  Mensagens de pacientes
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">Conversas recentes entre pacientes e a equipe.</p>
              </div>
            </div>
            <Button asChild size="sm" variant="outline">
              <Link href="/messages">Abrir mensagens</Link>
            </Button>
          </div>
          <div className="mt-4">
            {threads.isPending ? (
              <LoadingState rows={2} />
            ) : threads.isError ? (
              <ErrorState description={describeApiError(threads.error)} onRetry={() => void threads.refetch()} />
            ) : threadItems.length === 0 ? (
              <EmptyState
                icon={MessageSquareIcon}
                title="Sem mensagens de pacientes"
                description="Quando um paciente enviar uma mensagem pelo portal, a conversa aparece aqui e em Mensagens."
                action={
                  <Button asChild size="sm" variant="outline">
                    <Link href="/messages">Abrir mensagens</Link>
                  </Button>
                }
                className="rounded-xl bg-muted/20"
              />
            ) : (
              <ul className="space-y-2">
                {threadItems.slice(0, 4).map((thread) => (
                  <li key={thread.patientContactId}>
                    <Link
                      href="/messages"
                      className="flex items-start gap-3 rounded-xl border p-3 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-violet-500/10 text-xs font-semibold text-violet-700">
                        {initials(thread.patientName)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-medium">{thread.patientName ?? "Paciente"}</p>
                          <span className="text-[11px] text-muted-foreground">{formatListTime(thread.lastAt)}</span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{thread.lastBody}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {thread.clinicalCount > 0 ? <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-700">Equipe clínica</span> : null}
                          {thread.lastRoutedTo === "reception" ? <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-800">Recepção</span> : null}
                          {thread.lastRoutedTo === "clinical" ? <span className="rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-700">Clínico</span> : null}
                          <span className="text-[10px] text-muted-foreground">{thread.total} mensagem(ns)</span>
                        </div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {isManager ? (
          <section aria-labelledby="pending-registrations-heading" className={card}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-teal-500/10 text-teal-700" aria-hidden>
                  <UserRoundPlusIcon className="size-5" />
                </span>
                <div>
                  <h2 id="pending-registrations-heading" className="font-sans text-[15px] font-semibold">
                    Cadastros de profissionais pendentes
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">Profissionais que se cadastraram e aguardam liberação do gestor.</p>
                </div>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href="/users">Gerenciar em Usuários</Link>
              </Button>
            </div>
            <div className="mt-4">
              {registrations.isPending ? (
                <LoadingState rows={2} />
              ) : registrations.isError ? (
                <ErrorState description={describeApiError(registrations.error)} onRetry={() => void registrations.refetch()} />
              ) : registrationItems.length === 0 ? (
                <EmptyState
                  icon={UserRoundPlusIcon}
                  title="Nenhum cadastro pendente"
                  description="Novos cadastros de profissionais aparecem aqui para você liberar ou rejeitar."
                  action={
                    <Button asChild size="sm" variant="outline">
                      <Link href="/users">Abrir Usuários</Link>
                    </Button>
                  }
                  className="rounded-xl bg-muted/20"
                />
              ) : (
                <ul className="space-y-2">
                  {registrationItems.slice(0, 5).map((registration) => (
                    <li key={registration.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium">{registration.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {SPECIALTY_LABELS[registration.specialty] ?? registration.specialty} · registro {registration.registry} · {registration.email}
                        </p>
                      </div>
                      <Button size="xs" onClick={() => approveRegistration.mutate(registration.id)} disabled={approveRegistration.isPending}>
                        Liberar cadastro
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ) : null}
      </div>

      <section aria-labelledby="shortcuts-heading" className={card}>
        <div className="flex items-center gap-2">
          <SparklesIcon className="size-4 text-primary" aria-hidden />
          <h2 id="shortcuts-heading" className="font-sans text-[15px] font-semibold">
            Atalhos rápidos
          </h2>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {shortcuts.map((shortcut) => {
            const Icon = shortcut.icon;
            return (
              <Link
                key={shortcut.href}
                href={shortcut.href}
                className="flex items-center gap-2.5 rounded-xl border bg-muted/20 px-3.5 py-2.5 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className={cn("flex size-8 items-center justify-center rounded-lg", shortcut.iconClass)} aria-hidden>
                  <Icon className="size-4" />
                </span>
                {shortcut.label}
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function DashboardPage() {
  return (
    <PageGuard>
      <DashboardContent />
    </PageGuard>
  );
}
