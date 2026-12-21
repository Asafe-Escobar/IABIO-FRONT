"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  CalendarClockIcon,
  CheckCircle2Icon,
  ChevronRightIcon,
  ClipboardListIcon,
  MinusIcon,
  PillIcon,
  ScaleIcon,
  SparklesIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react";

import { ErrorState, LoadingState } from "@/components/states/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api, describeApiError, unwrap } from "@/lib/api";
import { formatListTime } from "@/features/inbox/format";
import { cn } from "@/lib/utils";

import { PreConsultSummaryCard } from "./pre-consult-summary-card";
import { clinicalKeys, type ClinicalTab } from "./query-keys";

/** Initials for the patient avatar (first + last name, max two letters). */
export function patientInitials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "P";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

const decimal = (value: number, digits = 1) => value.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

type Delta = { text: string; dir: "up" | "down" | "flat" };

function signedDelta(current: number, previous: number, unit: string): Delta {
  const diff = current - previous;
  if (Math.abs(diff) < 0.05) return { text: "sem variação", dir: "flat" };
  return { text: `${diff > 0 ? "+" : "−"}${decimal(Math.abs(diff))} ${unit}`, dir: diff > 0 ? "up" : "down" };
}

function appointmentParts(iso: string) {
  const date = new Date(iso);
  return {
    month: date.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "").toUpperCase(),
    dayNumber: date.toLocaleDateString("pt-BR", { day: "2-digit" }),
    time: date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
  };
}

interface OverviewCardProps {
  id: string;
  icon: LucideIcon;
  iconClass: string;
  title: string;
  badge?: React.ReactNode;
  actions?: { label: string; onClick: () => void }[];
  children: React.ReactNode;
  className?: string;
}

function OverviewCard({ id, icon: Icon, iconClass, title, badge, actions, children, className }: OverviewCardProps) {
  return (
    <section
      aria-labelledby={id}
      className={cn("flex flex-col rounded-2xl border bg-card p-5 shadow-xs transition-shadow hover:shadow-md", className)}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", iconClass)} aria-hidden>
            <Icon className="size-5" />
          </span>
          <h3 id={id} className="font-sans text-[15px] font-semibold">
            {title}
          </h3>
        </div>
        {badge}
      </div>
      <div className="mt-4 flex-1 text-sm">{children}</div>
      {actions?.length ? (
        <div className="mt-4 flex flex-wrap items-center gap-1 border-t pt-3">
          {actions.map((action, index) => (
            <Button
              key={action.label}
              size="sm"
              variant="ghost"
              className={cn("h-7 gap-1 px-2 text-primary hover:bg-primary/10", index > 0 && "text-muted-foreground hover:text-foreground")}
              onClick={action.onClick}
            >
              {action.label}
              <ChevronRightIcon className="size-4" aria-hidden />
            </Button>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function CardBody({
  isPending,
  isError,
  error,
  onRetry,
  children,
}: {
  isPending: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  children: React.ReactNode;
}) {
  if (isPending) return <LoadingState rows={2} />;
  if (isError) return <ErrorState description={describeApiError(error)} onRetry={onRetry} className="py-6" />;
  return <>{children}</>;
}

function MiniEmpty({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-dashed bg-muted/30 p-3.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground" aria-hidden>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium">{title}</p>
        {children ? <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{children}</p> : null}
      </div>
    </div>
  );
}

function DeltaPill({ delta }: { delta: Delta }) {
  const Icon = delta.dir === "up" ? TrendingUpIcon : delta.dir === "down" ? TrendingDownIcon : MinusIcon;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
      <Icon className="size-3" aria-hidden />
      {delta.text}
    </span>
  );
}

function NextAppointmentCard({ pid, onNavigate }: { pid: string; onNavigate: (tab: ClinicalTab) => void }) {
  const timeline = useQuery({
    queryKey: clinicalKeys.timeline(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/timeline", { params: { path: { patientContactId: pid } }, signal })),
  });
  const [now] = useState(() => Date.now());
  const next = (timeline.data?.items ?? [])
    .filter((e) => e.type === "appointment" && new Date(e.at).getTime() >= now && (e.status === "scheduled" || e.status === "confirmed"))
    .sort((a, b) => a.at.localeCompare(b.at))[0];
  return (
    <OverviewCard
      id="overview-next-appointment"
      icon={CalendarClockIcon}
      iconClass="bg-sky-500/10 text-sky-700"
      title="Próxima consulta"
      actions={[{ label: "Ver linha do tempo", onClick: () => onNavigate("evolution") }]}
    >
      <CardBody isPending={timeline.isPending} isError={timeline.isError} error={timeline.error} onRetry={() => void timeline.refetch()}>
        {next ? (
          <div className="flex items-start gap-4">
            <div className="flex min-w-16 shrink-0 flex-col items-center rounded-xl bg-sky-500/10 px-3 py-2 text-sky-800">
              <span className="text-[11px] font-semibold uppercase tracking-wide">{appointmentParts(next.at).month}</span>
              <span className="font-heading text-2xl font-semibold leading-tight">{appointmentParts(next.at).dayNumber}</span>
            </div>
            <div className="min-w-0">
              <p className="font-heading text-lg font-semibold leading-tight">{next.title}</p>
              <p className="mt-1 text-sm text-foreground/80">
                {appointmentParts(next.at).time}
                {next.professional ? ` · ${next.professional}` : ""}
              </p>
              {next.detail ? <p className="mt-0.5 text-xs text-muted-foreground">{next.detail}</p> : null}
            </div>
          </div>
        ) : (
          <MiniEmpty icon={CalendarClockIcon} title="Nenhuma consulta agendada">
            Quando houver uma consulta futura, ela aparece aqui com data, horário e profissional.
          </MiniEmpty>
        )}
      </CardBody>
    </OverviewCard>
  );
}

function BodyCompositionCard({ pid, onNavigate }: { pid: string; onNavigate: (tab: ClinicalTab) => void }) {
  const list = useQuery({
    queryKey: clinicalKeys.measurements(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/measurements", { params: { path: { patientContactId: pid } }, signal })),
  });
  const sorted = [...(list.data?.items ?? [])].sort((a, b) => b.measuredAt.localeCompare(a.measuredAt));
  const latest = sorted[0];
  const previous = sorted[1];
  const stats = latest
    ? [
        {
          label: "Peso",
          value: latest.weightKg != null ? `${decimal(latest.weightKg)} kg` : "—",
          delta: latest.weightKg != null && previous?.weightKg != null ? signedDelta(latest.weightKg, previous.weightKg, "kg") : null,
        },
        {
          label: "Gordura",
          value: latest.bodyFatPct != null ? `${decimal(latest.bodyFatPct)}%` : "—",
          delta: latest.bodyFatPct != null && previous?.bodyFatPct != null ? signedDelta(latest.bodyFatPct, previous.bodyFatPct, "p.p.") : null,
        },
        {
          label: "Massa magra",
          value: latest.leanMassKg != null ? `${decimal(latest.leanMassKg)} kg` : "—",
          delta: latest.leanMassKg != null && previous?.leanMassKg != null ? signedDelta(latest.leanMassKg, previous.leanMassKg, "kg") : null,
        },
      ]
    : [];
  return (
    <OverviewCard
      id="overview-body"
      icon={ScaleIcon}
      iconClass="bg-amber-500/10 text-amber-700"
      title="Composição corporal"
      actions={[{ label: latest ? "Ver composição" : "Registrar medida", onClick: () => onNavigate("body") }]}
    >
      <CardBody isPending={list.isPending} isError={list.isError} error={list.error} onRetry={() => void list.refetch()}>
        {latest ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              {stats.map((stat) => (
                <div key={stat.label} className="rounded-xl bg-muted/40 p-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{stat.label}</p>
                  <p className="mt-0.5 font-heading text-lg font-semibold leading-tight tabular-nums">{stat.value}</p>
                  <div className="mt-1.5">{stat.delta ? <DeltaPill delta={stat.delta} /> : <span className="text-[11px] text-muted-foreground">—</span>}</div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Última medida em {new Date(latest.measuredAt).toLocaleDateString("pt-BR")}
              {previous ? " · variação vs. anterior" : ""}
            </p>
          </>
        ) : (
          <MiniEmpty icon={ScaleIcon} title="Nenhuma medida registrada">
            Registre uma bioimpedância ou medida manual para acompanhar peso, gordura e massa magra.
          </MiniEmpty>
        )}
      </CardBody>
    </OverviewCard>
  );
}

function AlertsCard({ pid, onNavigate }: { pid: string; onNavigate: (tab: ClinicalTab) => void }) {
  const examAlerts = useQuery({
    queryKey: clinicalKeys.examAlerts(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/exam-alerts", { params: { path: { patientContactId: pid } }, signal })),
  });
  const checkAlerts = useQuery({
    queryKey: clinicalKeys.alerts,
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/check-in-alerts", { signal })),
  });
  const examItems = examAlerts.data?.items ?? [];
  const checkItems = (checkAlerts.data?.items ?? []).filter((a) => a.patientContactId === pid && !a.handledAt);
  const total = examItems.length + checkItems.length;
  return (
    <OverviewCard
      id="overview-alerts"
      icon={TriangleAlertIcon}
      iconClass={total > 0 ? "bg-destructive/10 text-destructive" : "bg-emerald-500/10 text-emerald-700"}
      title="Alertas de exames e check-ins"
      actions={[
        { label: "Ver exames", onClick: () => onNavigate("exams") },
        { label: "Ver check-ins", onClick: () => onNavigate("alerts") },
      ]}
    >
      <CardBody
        isPending={examAlerts.isPending || checkAlerts.isPending}
        isError={examAlerts.isError || checkAlerts.isError}
        error={examAlerts.error ?? checkAlerts.error}
        onRetry={() => {
          if (examAlerts.isError) void examAlerts.refetch();
          if (checkAlerts.isError) void checkAlerts.refetch();
        }}
      >
        {total === 0 ? (
          <MiniEmpty icon={CheckCircle2Icon} title="Tudo em dia">
            Nenhum exame crítico nem alerta de check-in em aberto para este paciente.
          </MiniEmpty>
        ) : (
          <div className="space-y-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Exames críticos</p>
              {examItems.length ? (
                <ul className="mt-1.5 space-y-1.5">
                  {examItems.slice(0, 3).map((a) => (
                    <li key={`${a.examId}-${a.name}`} className="flex items-center justify-between gap-2 rounded-lg bg-destructive/5 px-2.5 py-1.5 text-xs text-destructive">
                      <span className="font-medium">{a.label ?? a.name}</span>
                      <span className="tabular-nums">
                        {a.value} {a.unit ?? ""}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">Nenhum exame crítico.</p>
              )}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Check-ins</p>
              {checkItems.length ? (
                <ul className="mt-1.5 space-y-1.5">
                  {checkItems.slice(0, 3).map((a) => (
                    <li key={a.id} className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-900">
                      <span className="font-medium">Semana de {new Date(a.weekStart).toLocaleDateString("pt-BR")}</span>
                      <p className="mt-0.5 text-amber-800/90">{a.notes ?? `Energia ${a.energy}/5 · Sono ${a.sleep}/5 · Estresse ${a.stress}/5`}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">Nenhum alerta de check-in.</p>
              )}
            </div>
          </div>
        )}
      </CardBody>
    </OverviewCard>
  );
}

function EvolutionCard({ pid, onNavigate }: { pid: string; onNavigate: (tab: ClinicalTab) => void }) {
  const evolution = useQuery({
    queryKey: clinicalKeys.evolution(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/evolution", { params: { path: { patientContactId: pid } }, signal })),
  });
  const latest = evolution.data?.items[0];
  const level = latest
    ? latest.analysis.alerts.some((a) => a.level === "critical")
      ? "critical"
      : latest.analysis.alerts.some((a) => a.level === "warning")
        ? "warning"
        : "stable"
    : null;
  const levelLabel = level === "critical" ? "Nível crítico" : level === "warning" ? "Nível de atenção" : "Estável";
  const levelClass =
    level === "critical"
      ? "bg-destructive/10 text-destructive"
      : level === "warning"
        ? "bg-amber-500/15 text-amber-800"
        : "bg-emerald-500/10 text-emerald-700";
  return (
    <OverviewCard
      id="overview-evolution"
      icon={SparklesIcon}
      iconClass="bg-ai-soft text-ai"
      title="Evolução por IA"
      badge={latest ? <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", levelClass)}>{levelLabel}</span> : undefined}
      actions={[{ label: "Ver evolução", onClick: () => onNavigate("evolution") }]}
    >
      <CardBody isPending={evolution.isPending} isError={evolution.isError} error={evolution.error} onRetry={() => void evolution.refetch()}>
        {latest ? (
          <>
            <p className="line-clamp-4 text-sm leading-relaxed text-foreground/90">{latest.analysis.summary}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              {latest.source === "check_in" ? "Check-in semanal" : latest.source === "exam" ? "Exame" : latest.source === "measurement" ? "Medida corporal" : "Sob demanda"} · {formatListTime(latest.createdAt)}
            </p>
          </>
        ) : (
          <MiniEmpty icon={SparklesIcon} title="Nenhuma leitura de evolução ainda">
            Gere uma leitura por IA ou aguarde o próximo check-in para ver tendências e próximos passos.
          </MiniEmpty>
        )}
      </CardBody>
    </OverviewCard>
  );
}

function NotesCard({ pid, onNavigate }: { pid: string; onNavigate: (tab: ClinicalTab) => void }) {
  const notes = useQuery({
    queryKey: clinicalKeys.notes(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/notes", { params: { path: { patientContactId: pid } }, signal })),
  });
  const items = notes.data?.items ?? [];
  const validated = items.filter((n) => n.status === "validated").length;
  const drafts = items.filter((n) => n.status === "draft").length;
  const latest = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return (
    <OverviewCard
      id="overview-notes"
      icon={ClipboardListIcon}
      iconClass="bg-emerald-500/10 text-emerald-700"
      title="Prontuário"
      actions={[{ label: items.length ? "Abrir prontuário" : "Escrever primeiro SOAP", onClick: () => onNavigate("notes") }]}
    >
      <CardBody isPending={notes.isPending} isError={notes.isError} error={notes.error} onRetry={() => void notes.refetch()}>
        {items.length === 0 ? (
          <MiniEmpty icon={ClipboardListIcon} title="Nenhum prontuário registrado">
            Comece pelo SOAP para registrar a consulta e liberar relatórios ao paciente.
          </MiniEmpty>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-emerald-500/10 p-3">
                <p className="font-heading text-2xl font-semibold leading-none text-emerald-700 tabular-nums">{validated}</p>
                <p className="mt-1 text-xs text-emerald-800">{validated === 1 ? "nota validada" : "notas validadas"}</p>
              </div>
              <div className="rounded-xl bg-amber-500/10 p-3">
                <p className="font-heading text-2xl font-semibold leading-none text-amber-700 tabular-nums">{drafts}</p>
                <p className="mt-1 text-xs text-amber-800">{drafts === 1 ? "rascunho" : "rascunhos"}</p>
              </div>
            </div>
            {latest ? (
              <p className="mt-3 text-xs text-muted-foreground">
                Última atualização em {formatListTime(latest.createdAt)}
                {latest.authorName ? ` · ${latest.authorName}` : ""}
              </p>
            ) : null}
          </>
        )}
      </CardBody>
    </OverviewCard>
  );
}

function PrescriptionsCard({ pid, onNavigate }: { pid: string; onNavigate: (tab: ClinicalTab) => void }) {
  const list = useQuery({
    queryKey: clinicalKeys.prescriptions(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/prescriptions", { params: { path: { patientContactId: pid } }, signal })),
  });
  const items = list.data?.items ?? [];
  const active = items.filter((r) => r.status === "signed");
  const drafts = items.filter((r) => r.status === "draft").length;
  return (
    <OverviewCard
      id="overview-prescriptions"
      icon={PillIcon}
      iconClass="bg-violet-500/10 text-violet-700"
      title="Receitas ativas"
      actions={[{ label: "Ver receitas", onClick: () => onNavigate("prescriptions") }]}
    >
      <CardBody isPending={list.isPending} isError={list.isError} error={list.error} onRetry={() => void list.refetch()}>
        {active.length ? (
          <>
            <ul className="space-y-2">
              {active.slice(0, 2).flatMap((rx) =>
                rx.items.slice(0, 2).map((item, index) => (
                  <li key={`${rx.id}-${index}`} className="flex items-start justify-between gap-2 rounded-xl bg-emerald-500/5 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{item.name}</p>
                      {item.dose || item.frequency ? (
                        <p className="truncate text-xs text-muted-foreground">{[item.dose, item.frequency].filter(Boolean).join(" · ")}</p>
                      ) : null}
                    </div>
                    <span className="shrink-0 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700">Assinada</span>
                  </li>
                )),
              )}
            </ul>
            {drafts > 0 ? (
              <p className="mt-2 text-xs text-amber-700">
                {drafts} {drafts === 1 ? "rascunho aguardando assinatura" : "rascunhos aguardando assinatura"}
              </p>
            ) : null}
          </>
        ) : (
          <MiniEmpty icon={PillIcon} title="Nenhuma receita ativa">
            {drafts > 0 ? `${drafts} ${drafts === 1 ? "rascunho aguardando assinatura" : "rascunhos aguardando assinatura"}.` : "Crie e assine uma receita para este paciente."}
          </MiniEmpty>
        )}
      </CardBody>
    </OverviewCard>
  );
}

export function OverviewSection({ pid, onNavigate }: { pid: string; onNavigate: (tab: ClinicalTab) => void }) {
  return (
    <div className="space-y-4">
      <PreConsultSummaryCard pid={pid} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <NextAppointmentCard pid={pid} onNavigate={onNavigate} />
        <AlertsCard pid={pid} onNavigate={onNavigate} />
        <EvolutionCard pid={pid} onNavigate={onNavigate} />
        <BodyCompositionCard pid={pid} onNavigate={onNavigate} />
        <NotesCard pid={pid} onNavigate={onNavigate} />
        <PrescriptionsCard pid={pid} onNavigate={onNavigate} />
      </div>
    </div>
  );
}

/** Strong patient header shown above the tabs: avatar with initials, name and open-alerts badge. */
export function PatientHero({ pid, name, onNavigate }: { pid: string; name: string; onNavigate: (tab: ClinicalTab) => void }) {
  const examAlerts = useQuery({
    queryKey: clinicalKeys.examAlerts(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/exam-alerts", { params: { path: { patientContactId: pid } }, signal })),
  });
  const checkAlerts = useQuery({
    queryKey: clinicalKeys.alerts,
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/check-in-alerts", { signal })),
  });
  const openExam = examAlerts.data?.items.length ?? 0;
  const openCheck = (checkAlerts.data?.items ?? []).filter((a) => a.patientContactId === pid && !a.handledAt).length;
  const total = openExam + openCheck;
  const loading = examAlerts.isPending || checkAlerts.isPending;
  const error = examAlerts.isError || checkAlerts.isError;
  return (
    <section aria-label="Paciente selecionado" className="relative overflow-hidden rounded-2xl border bg-card p-5 shadow-xs sm:p-6">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-r from-primary/10 via-ai-soft to-transparent" aria-hidden />
      <div className="relative flex flex-wrap items-center gap-4">
        <span
          aria-hidden
          className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary font-heading text-lg font-semibold text-primary-foreground shadow-sm ring-4 ring-card"
        >
          {patientInitials(name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Prontuário do paciente</p>
          <h2 className="truncate font-heading text-2xl font-semibold leading-tight">{name}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {loading ? (
              <Badge variant="outline">Verificando alertas…</Badge>
            ) : error ? (
              <Badge variant="outline">Alertas indisponíveis</Badge>
            ) : total > 0 ? (
              <Badge variant="destructive" className="gap-1">
                <TriangleAlertIcon aria-hidden />
                {total} {total === 1 ? "alerta aberto" : "alertas abertos"}
              </Badge>
            ) : (
              <Badge variant="secondary" className="gap-1 bg-emerald-500/10 text-emerald-700">
                <CheckCircle2Icon aria-hidden />
                Sem alertas abertos
              </Badge>
            )}
            {!loading && !error && total > 0 ? (
              <span className="text-xs text-muted-foreground">
                {openExam ? `${openExam} de exame${openExam === 1 ? "" : "s"} crítico${openExam === 1 ? "" : "s"}` : ""}
                {openExam && openCheck ? " · " : ""}
                {openCheck ? `${openCheck} de check-in` : ""}
              </span>
            ) : null}
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => onNavigate("notes")}>
          <ClipboardListIcon aria-hidden />
          Ir para prontuário
        </Button>
      </div>
    </section>
  );
}
