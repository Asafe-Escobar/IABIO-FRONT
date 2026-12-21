"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { PageGuard } from "@/components/layout/page-guard";
import { PageHeader } from "@/components/layout/page-header";
import { ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, describeApiError, unwrap } from "@/lib/api";
import { actionErrorMessage } from "@/features/inbox/errors";
import { formatListTime } from "@/features/inbox/format";
import { cn } from "@/lib/utils";

import { APPOINTMENT_STATUS_LABELS, AppointmentStatusActions } from "./appointment-actions";

const KEY = ["agenda"] as const;
const useInvalidate = () => {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: KEY });
};

const card = "rounded-2xl border bg-card p-5";
const pill = "rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground";

const TYPE_LABELS: Record<string, string> = { first_visit: "1ª consulta (1h30)", return: "Retorno (40 min)", bioimpedance: "Bioimpedância (20 min)", other: "Consulta (30 min)" };
const STATUS_LABELS = APPOINTMENT_STATUS_LABELS;
const SPECIALTY_LABELS: Record<string, string> = { physician: "Médico(a)", nutritionist: "Nutricionista", nurse: "Enfermeiro(a)", physiotherapist: "Fisioterapeuta" };

const STATUS_CLASS: Record<string, string> = {
  scheduled: "bg-amber-500/10 text-amber-800",
  confirmed: "bg-sky-500/10 text-sky-700",
  attended: "bg-emerald-500/10 text-emerald-700",
  cancelled: "bg-muted text-muted-foreground",
  no_show: "bg-destructive/10 text-destructive",
};

function localDayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Groups appointments by local calendar day, preserving chronological order. */
function groupByDay<T extends { id: string; scheduledAt: string }>(items: T[], today: Date) {
  const todayKey = localDayKey(today);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowKey = localDayKey(tomorrow);
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = localDayKey(new Date(item.scheduledAt));
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, groupItems]) => {
      const date = new Date(groupItems[0]!.scheduledAt);
      const longDate = date.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
      const prefix = key === todayKey ? "Hoje" : key === tomorrowKey ? "Amanhã" : null;
      return {
        key,
        label: prefix ? `${prefix} · ${longDate}` : longDate,
        items: groupItems.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)),
      };
    });
}

function ContactSelect({ id, label, value, onChange, contacts }: { id: string; label: string; value: string; onChange: (v: string) => void; contacts: { id: string; name: string | null; phoneE164: string }[] }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select id={id} className="h-9 w-full rounded-md border bg-card px-2 text-sm" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Selecione…</option>
        {contacts.map((c) => (
          <option key={c.id} value={c.id}>{c.name ?? c.phoneE164}</option>
        ))}
      </select>
    </div>
  );
}

export function AgendaPage() {
  const invalidate = useInvalidate();
  const appointments = useQuery({ queryKey: [...KEY, "appointments"], queryFn: ({ signal }) => unwrap(api.GET("/v1/appointments", { signal })) });
  const doctors = useQuery({ queryKey: [...KEY, "doctors"], queryFn: ({ signal }) => unwrap(api.GET("/v1/doctors", { signal })) });
  const contacts = useQuery({ queryKey: [...KEY, "contacts"], queryFn: ({ signal }) => unwrap(api.GET("/v1/contacts", { params: { query: { limit: 100 } }, signal })) });
  const waitlist = useQuery({ queryKey: [...KEY, "waitlist"], queryFn: ({ signal }) => unwrap(api.GET("/v1/waitlist", { params: { query: { status: "waiting" } }, signal })) });
  const anamnesis = useQuery({ queryKey: [...KEY, "anamnesis"], queryFn: ({ signal }) => unwrap(api.GET("/v1/anamnesis", { signal })) });
  const alerts = useQuery({ queryKey: [...KEY, "alerts"], queryFn: ({ signal }) => unwrap(api.GET("/v1/check-in-alerts", { signal })) });

  const contactList = contacts.data?.items ?? [];
  const doctorList = doctors.data?.items ?? [];
  const appointmentList = appointments.data?.items ?? [];
  const contactName = (id: string) => contactList.find((c) => c.id === id)?.name ?? "Paciente";

  const [today] = useState(() => new Date());
  const [doctorFilter, setDoctorFilter] = useState("");
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const filteredAppointments = doctorFilter ? appointmentList.filter((a) => a.doctorUserId === doctorFilter) : appointmentList;
  const dayGroups = groupByDay(filteredAppointments, today);

  const [appt, setAppt] = useState({ contactId: "", type: "first_visit", scheduledAt: "", doctorUserId: "", specialty: "" });
  const createAppt = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/v1/appointments", {
          body: {
            contactId: appt.contactId,
            type: appt.type as "first_visit" | "return" | "bioimpedance" | "other",
            scheduledAt: new Date(appt.scheduledAt).toISOString(),
            doctorUserId: appt.doctorUserId || undefined,
            specialty: appt.specialty || undefined,
          },
        }),
      ),
    onSuccess: () => {
      setAppt({ ...appt, scheduledAt: "", specialty: "" });
      setScheduleError(null);
      invalidate();
      toast.success("Consulta agendada. A duração padrão do tipo foi aplicada.");
    },
    onError: (e) => {
      const message = actionErrorMessage(e);
      setScheduleError(message);
      toast.error("Não foi possível agendar", { description: message });
    },
  });

  const [wait, setWait] = useState({ contactId: "", specialty: "", priority: "0" });
  const addWait = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/waitlist", { body: { contactId: wait.contactId, specialty: wait.specialty || undefined, priority: Number(wait.priority) || 0 } })),
    onSuccess: () => {
      setWait({ contactId: "", specialty: "", priority: "0" });
      invalidate();
      toast.success("Paciente entrou na fila de espera.");
    },
    onError: (e) => toast.error("Não foi possível adicionar à fila", { description: actionErrorMessage(e) }),
  });
  const scheduleWait = useMutation({
    mutationFn: (id: string) => unwrap(api.PATCH("/v1/waitlist/{id}", { params: { path: { id } }, body: { status: "scheduled" } })),
    onSuccess: () => {
      invalidate();
      toast.success("Encaixe marcado como agendado.");
    },
    onError: (e) => toast.error("Não foi possível atualizar", { description: actionErrorMessage(e) }),
  });

  const [anamnesisContact, setAnamnesisContact] = useState("");
  const [link, setLink] = useState<string | null>(null);
  const sendAnamnesis = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/anamnesis", { body: { contactId: anamnesisContact } })),
    onSuccess: (r) => {
      setLink(r.path);
      invalidate();
      toast.success("Link de anamnese gerado.");
    },
    onError: (e) => toast.error("Não foi possível gerar o link", { description: actionErrorMessage(e) }),
  });

  const handleAlert = useMutation({
    mutationFn: (id: string) => unwrap(api.POST("/v1/check-in-alerts/{id}/handle", { params: { path: { id } } })),
    onSuccess: () => {
      invalidate();
      toast.success("Alerta administrativo resolvido.");
    },
    onError: (e) => toast.error("Não foi possível resolver", { description: actionErrorMessage(e) }),
  });

  const loading = appointments.isPending || doctors.isPending || contacts.isPending;
  const error = appointments.error ?? doctors.error ?? contacts.error;

  return (
    <PageGuard>
      <div className="space-y-6">
        <PageHeader title="Agenda" description="Consultas, fila de espera, anamnese pré-consulta e alertas administrativos da recepção." />
        {loading ? (
          <LoadingState rows={6} />
        ) : error ? (
          <ErrorState description={describeApiError(error)} onRetry={() => void Promise.all([appointments.refetch(), doctors.refetch(), contacts.refetch()])} />
        ) : (
          <>
            <section aria-labelledby="appointments-heading" className={card}>
              <h2 id="appointments-heading" className="font-sans text-[15px] font-semibold">Consultas</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
                <ContactSelect id="appt-contact" label="Paciente" value={appt.contactId} onChange={(v) => setAppt({ ...appt, contactId: v })} contacts={contactList} />
                <div className="space-y-1.5">
                  <Label htmlFor="appt-type">Tipo</Label>
                  <select id="appt-type" className="h-9 w-full rounded-md border bg-card px-2 text-sm" value={appt.type} onChange={(e) => setAppt({ ...appt, type: e.target.value })}>
                    {Object.entries(TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="appt-when">Data e hora</Label>
                  <Input id="appt-when" type="datetime-local" value={appt.scheduledAt} onChange={(e) => setAppt({ ...appt, scheduledAt: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="appt-doctor">Profissional</Label>
                  <select id="appt-doctor" className="h-9 w-full rounded-md border bg-card px-2 text-sm" value={appt.doctorUserId} onChange={(e) => setAppt({ ...appt, doctorUserId: e.target.value })}>
                    <option value="">Sem profissional</option>
                    {doctorList.map((d) => <option key={d.id} value={d.id}>{d.name} · {SPECIALTY_LABELS[d.specialty] ?? d.specialty}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="appt-specialty">Especialidade</Label>
                  <Input id="appt-specialty" value={appt.specialty} onChange={(e) => setAppt({ ...appt, specialty: e.target.value })} placeholder="Ex.: Nutrição esportiva" />
                </div>
                <div className="flex items-end">
                  <Button className="w-full" onClick={() => createAppt.mutate()} disabled={createAppt.isPending || !appt.contactId || !appt.scheduledAt}>Agendar</Button>
                </div>
              </div>
              {scheduleError ? (
                <div role="alert" className="mt-3 flex items-start justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                  <span>{scheduleError}</span>
                  <button type="button" className="text-xs underline" onClick={() => setScheduleError(null)}>
                    Fechar
                  </button>
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-sans text-sm font-semibold">Consultas agendadas</h3>
                <div className="flex items-center gap-2">
                  <Label htmlFor="appt-filter-doctor" className="text-xs">
                    Filtrar por profissional
                  </Label>
                  <select
                    id="appt-filter-doctor"
                    aria-label="Filtrar por profissional"
                    className="h-9 rounded-md border bg-card px-2 text-sm"
                    value={doctorFilter}
                    onChange={(e) => setDoctorFilter(e.target.value)}
                  >
                    <option value="">Todos os profissionais</option>
                    {doctorList.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} · {SPECIALTY_LABELS[d.specialty] ?? d.specialty}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {dayGroups.length === 0 ? (
                <div className="mt-3 rounded-xl border border-dashed bg-muted/20 px-4 py-6 text-center text-sm text-muted-foreground">
                  {doctorFilter ? "Nenhuma consulta para este profissional." : "Nenhuma consulta agendada. Use o formulário acima para agendar."}
                </div>
              ) : (
                <div className="mt-3 space-y-4">
                  {dayGroups.map((group) => (
                    <div key={group.key} className="overflow-hidden rounded-xl border">
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/40 px-3 py-2">
                        <h4 className="text-sm font-semibold capitalize">{group.label}</h4>
                        <span className={pill}>
                          {group.items.length} {group.items.length === 1 ? "consulta" : "consultas"}
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead className="text-left text-xs text-muted-foreground">
                            <tr>
                              <th className="p-2">Horário</th>
                              <th className="p-2">Paciente</th>
                              <th className="p-2">Tipo</th>
                              <th className="p-2">Duração</th>
                              <th className="p-2">Profissional</th>
                              <th className="p-2">Status</th>
                              <th className="p-2">Ações rápidas</th>
                            </tr>
                          </thead>
                          <tbody>
                            {group.items.map((a) => (
                              <tr key={a.id} className="border-t align-top">
                                <td className="p-2 font-medium whitespace-nowrap">{new Date(a.scheduledAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</td>
                                <td className="p-2">{a.contactName ?? "Paciente"}</td>
                                <td className="p-2">{TYPE_LABELS[a.type] ?? a.type}</td>
                                <td className="p-2 whitespace-nowrap">{a.durationMinutes} min</td>
                                <td className="p-2">{a.doctorName ?? "—"}</td>
                                <td className="p-2">
                                  <span className={cn("rounded-md px-2 py-0.5 text-xs font-medium", STATUS_CLASS[a.status] ?? "bg-muted text-muted-foreground")}>
                                    {STATUS_LABELS[a.status] ?? a.status}
                                  </span>
                                </td>
                                <td className="p-2">
                                  <AppointmentStatusActions appointmentId={a.id} status={a.status} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
              <section aria-labelledby="waitlist-heading" className={card}>
                <h2 id="waitlist-heading" className="font-sans text-[15px] font-semibold">Fila de espera</h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_80px_auto] sm:items-end">
                  <ContactSelect id="wait-contact" label="Paciente" value={wait.contactId} onChange={(v) => setWait({ ...wait, contactId: v })} contacts={contactList} />
                  <div className="space-y-1.5"><Label htmlFor="wait-specialty">Especialidade</Label><Input id="wait-specialty" value={wait.specialty} onChange={(e) => setWait({ ...wait, specialty: e.target.value })} /></div>
                  <div className="space-y-1.5"><Label htmlFor="wait-priority">Prioridade</Label><Input id="wait-priority" type="number" min={0} value={wait.priority} onChange={(e) => setWait({ ...wait, priority: e.target.value })} /></div>
                  <Button onClick={() => addWait.mutate()} disabled={addWait.isPending || !wait.contactId}>Adicionar</Button>
                </div>
                {waitlist.isPending ? <LoadingState rows={1} /> : waitlist.isError ? <ErrorState description={describeApiError(waitlist.error)} onRetry={() => void waitlist.refetch()} /> : waitlist.data.items.length === 0 ? (
                  <p className="mt-3 text-sm text-muted-foreground">Fila de espera vazia.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {waitlist.data.items.map((w) => (
                      <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm">
                        <span>{w.contactName ?? "Paciente"} {w.specialty ? `· ${w.specialty}` : ""} · prioridade {w.priority}</span>
                        <Button size="sm" variant="outline" onClick={() => scheduleWait.mutate(w.id)} disabled={scheduleWait.isPending}>Marcar encaixe</Button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section aria-labelledby="anamnesis-heading" className={card}>
                <h2 id="anamnesis-heading" className="font-sans text-[15px] font-semibold">Anamnese pré-consulta</h2>
                <p className="mt-1 text-xs text-muted-foreground">Envie o link ao paciente. A recepção vê apenas Pendente ou Preenchido.</p>
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <div className="min-w-48 flex-1">
                    <ContactSelect id="anamnesis-contact" label="Paciente" value={anamnesisContact} onChange={setAnamnesisContact} contacts={contactList} />
                  </div>
                  <Button onClick={() => sendAnamnesis.mutate()} disabled={sendAnamnesis.isPending || !anamnesisContact}>Gerar link</Button>
                </div>
                {link ? <p role="status" className="mt-3 rounded-lg bg-muted px-3 py-2 text-xs">Link gerado: <code>{link}</code></p> : null}
                {anamnesis.isPending ? <LoadingState rows={1} /> : anamnesis.isError ? <ErrorState description={describeApiError(anamnesis.error)} onRetry={() => void anamnesis.refetch()} /> : anamnesis.data.items.length === 0 ? (
                  <p className="mt-3 text-sm text-muted-foreground">Nenhuma anamnese enviada ainda.</p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {anamnesis.data.items.map((f) => (
                      <li key={f.id} className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm">
                        <span>{contactName(f.contactId)} · enviada {formatListTime(f.sentAt)}</span>
                        <span className={pill}>{f.status === "filled" ? "Preenchido" : "Pendente"}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <section aria-labelledby="admin-alerts-heading" className={card}>
              <h2 id="admin-alerts-heading" className="font-sans text-[15px] font-semibold">Alertas administrativos dos check-ins</h2>
              <p className="mt-1 text-xs text-muted-foreground">Somente pedidos administrativos chegam à recepção; sinais clínicos ficam com o médico.</p>
              {alerts.isPending ? <LoadingState rows={1} /> : alerts.isError ? <ErrorState description={describeApiError(alerts.error)} onRetry={() => void alerts.refetch()} /> : alerts.data.items.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">Nenhum alerta pendente.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {alerts.data.items.map((a) => (
                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm">
                      <span>{a.contactName ?? "Paciente"} · {new Date(a.weekStart).toLocaleDateString("pt-BR")}{a.notes ? ` · ${a.notes}` : ""}</span>
                      <Button size="sm" variant="outline" onClick={() => handleAlert.mutate(a.id)} disabled={handleAlert.isPending}>Resolver</Button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </PageGuard>
  );
}
