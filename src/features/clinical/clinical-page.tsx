"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { PageGuard } from "@/components/layout/page-guard";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { api, describeApiError, unwrap } from "@/lib/api";
import { actionErrorMessage } from "@/features/inbox/errors";
import { formatListTime } from "@/features/inbox/format";
import { cn } from "@/lib/utils";

const KEY = ["clinical"] as const;
const useInvalidate = () => {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: KEY });
};

const card = "rounded-2xl border bg-card p-5";
const pill = "rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground";

const PRESCRIPTION_KINDS = [
  { value: "simple", label: "Simples" },
  { value: "controlled", label: "Controle especial" },
  { value: "compounded", label: "Manipulada" },
  { value: "supplement", label: "Suplemento" },
] as const;

const SPECIALTY_LABELS: Record<string, string> = { physician: "Médico(a)", nutritionist: "Nutricionista", nurse: "Enfermeiro(a)", physiotherapist: "Fisioterapeuta" };
const ALERT_LEVEL_LABELS: Record<string, string> = { info: "Info", warning: "Atenção", critical: "Crítico" };

const EXAM_STATUS_LABELS: Record<string, string> = {
  in_target: "Na meta",
  in_reference: "Na referência",
  below_target: "Abaixo da meta",
  above_target: "Acima da meta",
  below_reference: "Abaixo da referência",
  above_reference: "Acima da referência",
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function NotesSection({ pid }: { pid: string }) {
  const invalidate = useInvalidate();
  const notes = useQuery({
    queryKey: [...KEY, "notes", pid],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/notes", { params: { path: { patientContactId: pid } }, signal })),
  });
  const empty = { subjective: "", objective: "", assessment: "", plan: "", icdCodes: "", privateNotes: "" };
  const [form, setForm] = useState(empty);
  const [spec, setSpec] = useState("all");
  const create = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/v1/clinical/patients/{patientContactId}/notes", {
          params: { path: { patientContactId: pid } },
          body: {
            subjective: form.subjective,
            objective: form.objective,
            assessment: form.assessment,
            plan: form.plan,
            icdCodes: form.icdCodes.split(",").map((c) => c.trim()).filter(Boolean),
            privateNotes: form.privateNotes || undefined,
          },
        }),
      ),
    onSuccess: () => {
      setForm(empty);
      invalidate();
      toast.success("Rascunho SOAP salvo. Valide para liberar relatórios.");
    },
    onError: (e) => toast.error("Não foi possível salvar o prontuário", { description: actionErrorMessage(e) }),
  });
  const validate = useMutation({
    mutationFn: (id: string) => unwrap(api.POST("/v1/clinical/notes/{id}/validate", { params: { path: { id } }, body: {} })),
    onSuccess: () => {
      invalidate();
      toast.success("Prontuário validado.");
    },
    onError: (e) => toast.error("Não foi possível validar", { description: actionErrorMessage(e) }),
  });
  if (notes.isPending) return <LoadingState rows={3} />;
  if (notes.isError) return <ErrorState description={describeApiError(notes.error)} onRetry={() => void notes.refetch()} />;
  const visible = notes.data.items.filter((n) => spec === "all" || (n.authorSpecialty ?? "physician") === spec);
  return (
    <div className="space-y-4">
      <div className={card}>
        <h3 className="font-sans text-[15px] font-semibold">Novo prontuário SOAP</h3>
        <p className="mt-1 text-xs text-muted-foreground">Notas privadas nunca aparecem no portal do paciente.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Subjetivo">
            <Textarea aria-label="Subjetivo" rows={2} value={form.subjective} onChange={(e) => setForm({ ...form, subjective: e.target.value })} />
          </Field>
          <Field label="Objetivo">
            <Textarea aria-label="Objetivo" rows={2} value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} />
          </Field>
          <Field label="Avaliação">
            <Textarea aria-label="Avaliação" rows={2} value={form.assessment} onChange={(e) => setForm({ ...form, assessment: e.target.value })} />
          </Field>
          <Field label="Plano">
            <Textarea aria-label="Plano" rows={2} value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })} />
          </Field>
          <Field label="CID-10 (separe por vírgula)">
            <Input aria-label="CID-10" placeholder="Ex.: E66.9, I10" value={form.icdCodes} onChange={(e) => setForm({ ...form, icdCodes: e.target.value })} />
          </Field>
          <Field label="Notas privadas (só o médico vê)">
            <Input aria-label="Notas privadas" value={form.privateNotes} onChange={(e) => setForm({ ...form, privateNotes: e.target.value })} />
          </Field>
        </div>
        <div className="mt-4">
          <Button onClick={() => create.mutate()} disabled={create.isPending}>
            Salvar rascunho
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor="note-specialty-filter" className="text-xs">Filtrar por especialidade</Label>
        <select id="note-specialty-filter" aria-label="Filtrar por especialidade" className="h-9 rounded-md border bg-card px-2 text-sm" value={spec} onChange={(e) => setSpec(e.target.value)}>
          <option value="all">Todas as especialidades</option>
          <option value="physician">Médico(a)</option>
          <option value="nutritionist">Nutricionista</option>
          <option value="nurse">Enfermeiro(a)</option>
          <option value="physiotherapist">Fisioterapeuta</option>
        </select>
      </div>
      {notes.data.items.length === 0 ? (
        <EmptyState title="Sem prontuários" description="Registre o primeiro SOAP deste paciente." />
      ) : visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum prontuário desta especialidade.</p>
      ) : (
        visible.map((note) => (
          <article key={note.id} className={card}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">Consultório · {formatListTime(note.createdAt)}</p>
                <p className="text-xs text-muted-foreground">{note.authorName ?? "Equipe"} · {SPECIALTY_LABELS[note.authorSpecialty ?? "physician"] ?? note.authorSpecialty}</p>
              </div>
              <span className={cn("rounded-md px-2 py-0.5 text-xs", note.status === "validated" ? "bg-emerald-500/10 text-emerald-700" : "bg-amber-500/10 text-amber-700")}>
                {note.status === "validated" ? "Validado" : "Rascunho"}
              </span>
            </div>
            <dl className="mt-3 space-y-1.5 text-sm">
              {note.subjective ? (<><dt className="text-xs text-muted-foreground">S — Subjetivo</dt><dd>{note.subjective}</dd></>) : null}
              {note.objective ? (<><dt className="text-xs text-muted-foreground">O — Objetivo</dt><dd>{note.objective}</dd></>) : null}
              {note.assessment ? (<><dt className="text-xs text-muted-foreground">A — Avaliação</dt><dd>{note.assessment}</dd></>) : null}
              {note.plan ? (<><dt className="text-xs text-muted-foreground">P — Plano</dt><dd>{note.plan}</dd></>) : null}
            </dl>
            {note.icdCodes.length ? <p className="mt-2 text-xs text-muted-foreground">CID: {note.icdCodes.join(", ")}</p> : null}
            {note.privateNotes ? <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-xs">Notas privadas: {note.privateNotes}</p> : null}
            {note.status === "draft" ? (
              <div className="mt-3">
                <Button size="sm" onClick={() => validate.mutate(note.id)} disabled={validate.isPending}>
                  Validar prontuário
                </Button>
              </div>
            ) : null}
          </article>
        ))
      )}
    </div>
  );
}

function BodySection({ pid }: { pid: string }) {
  const invalidate = useInvalidate();
  const list = useQuery({
    queryKey: [...KEY, "measurements", pid],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/measurements", { params: { path: { patientContactId: pid } }, signal })),
  });
  const [form, setForm] = useState({ measuredAt: new Date().toISOString().slice(0, 10), weightKg: "", bodyFatPct: "", leanMassKg: "", bmrKcal: "", source: "manual" });
  const add = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/v1/clinical/patients/{patientContactId}/measurements", {
          params: { path: { patientContactId: pid } },
          body: {
            measuredAt: new Date(`${form.measuredAt}T12:00:00`).toISOString(),
            weightKg: form.weightKg ? Number(form.weightKg) : undefined,
            bodyFatPct: form.bodyFatPct ? Number(form.bodyFatPct) : undefined,
            leanMassKg: form.leanMassKg ? Number(form.leanMassKg) : undefined,
            bmrKcal: form.bmrKcal ? Number(form.bmrKcal) : undefined,
            source: form.source as "manual" | "bioimpedance_ocr" | "dexa_ocr" | "wearable",
          },
        }),
      ),
    onSuccess: () => {
      setForm({ ...form, weightKg: "", bodyFatPct: "", leanMassKg: "", bmrKcal: "" });
      invalidate();
      toast.success("Medida registrada.");
    },
    onError: (e) => toast.error("Não foi possível salvar a medida", { description: actionErrorMessage(e) }),
  });
  return (
    <div className="space-y-4">
      <div className={card}>
        <h3 className="font-sans text-[15px] font-semibold">Nova medida de composição corporal</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Field label="Data"><Input aria-label="Data da medida" type="date" value={form.measuredAt} onChange={(e) => setForm({ ...form, measuredAt: e.target.value })} /></Field>
          <Field label="Peso (kg)"><Input aria-label="Peso" type="number" step="0.1" value={form.weightKg} onChange={(e) => setForm({ ...form, weightKg: e.target.value })} /></Field>
          <Field label="Gordura (%)"><Input aria-label="Gordura corporal" type="number" step="0.1" value={form.bodyFatPct} onChange={(e) => setForm({ ...form, bodyFatPct: e.target.value })} /></Field>
          <Field label="Massa magra (kg)"><Input aria-label="Massa magra" type="number" step="0.1" value={form.leanMassKg} onChange={(e) => setForm({ ...form, leanMassKg: e.target.value })} /></Field>
          <Field label="TMB (kcal)"><Input aria-label="TMB" type="number" value={form.bmrKcal} onChange={(e) => setForm({ ...form, bmrKcal: e.target.value })} /></Field>
          <Field label="Origem">
            <select aria-label="Origem da medida" className="h-9 w-full rounded-md border bg-card px-2 text-sm" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>
              <option value="manual">Manual</option>
              <option value="bioimpedance_ocr">Bioimpedância (OCR)</option>
              <option value="dexa_ocr">DEXA (OCR)</option>
              <option value="wearable">Wearable</option>
            </select>
          </Field>
        </div>
        <div className="mt-4"><Button onClick={() => add.mutate()} disabled={add.isPending}>Registrar medida</Button></div>
      </div>
      {list.isPending ? <LoadingState rows={2} /> : list.isError ? <ErrorState description={describeApiError(list.error)} onRetry={() => void list.refetch()} /> : list.data.items.length === 0 ? (
        <EmptyState title="Sem medidas" description="Registre a primeira bioimpedância ou medida manual." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
              <tr><th className="p-3">Data</th><th className="p-3">Peso</th><th className="p-3">Gordura</th><th className="p-3">Massa magra</th><th className="p-3">TMB</th><th className="p-3">Origem</th></tr>
            </thead>
            <tbody>
              {list.data.items.map((m) => (
                <tr key={m.id} className="border-b last:border-0">
                  <td className="p-3">{new Date(m.measuredAt).toLocaleDateString("pt-BR")}</td>
                  <td className="p-3">{m.weightKg != null ? `${m.weightKg} kg` : "—"}</td>
                  <td className="p-3">{m.bodyFatPct != null ? `${m.bodyFatPct}%` : "—"}</td>
                  <td className="p-3">{m.leanMassKg != null ? `${m.leanMassKg} kg` : "—"}</td>
                  <td className="p-3">{m.bmrKcal != null ? `${m.bmrKcal} kcal` : "—"}</td>
                  <td className="p-3"><span className={pill}>{m.source}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ExamsSection({ pid }: { pid: string }) {
  const invalidate = useInvalidate();
  const list = useQuery({
    queryKey: [...KEY, "exams", pid],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/exams", { params: { path: { patientContactId: pid } }, signal })),
  });
  const [form, setForm] = useState({ collectedAt: new Date().toISOString().slice(0, 10), labName: "", name: "", value: "", unit: "", referenceMin: "", referenceMax: "", targetMin: "", targetMax: "" });
  const add = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/v1/clinical/patients/{patientContactId}/exams", {
          params: { path: { patientContactId: pid } },
          body: {
            collectedAt: new Date(`${form.collectedAt}T12:00:00`).toISOString(),
            labName: form.labName || undefined,
            source: "manual",
            analytes: [{
              name: form.name,
              value: Number(form.value),
              unit: form.unit || undefined,
              referenceMin: form.referenceMin ? Number(form.referenceMin) : undefined,
              referenceMax: form.referenceMax ? Number(form.referenceMax) : undefined,
              targetMin: form.targetMin ? Number(form.targetMin) : undefined,
              targetMax: form.targetMax ? Number(form.targetMax) : undefined,
            }],
          },
        }),
      ),
    onSuccess: () => {
      setForm({ ...form, name: "", value: "", unit: "", referenceMin: "", referenceMax: "", targetMin: "", targetMax: "" });
      invalidate();
      toast.success("Exame registrado e comparado com as faixas.");
    },
    onError: (e) => toast.error("Não foi possível salvar o exame", { description: actionErrorMessage(e) }),
  });
  return (
    <div className="space-y-4">
      <div className={card}>
        <h3 className="font-sans text-[15px] font-semibold">Novo exame / analito</h3>
        <p className="mt-1 text-xs text-muted-foreground">Compara a faixa de referência do laboratório com a faixa-alvo de performance e destaca valores críticos.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Field label="Coleta"><Input aria-label="Data da coleta" type="date" value={form.collectedAt} onChange={(e) => setForm({ ...form, collectedAt: e.target.value })} /></Field>
          <Field label="Laboratório"><Input aria-label="Laboratório" value={form.labName} onChange={(e) => setForm({ ...form, labName: e.target.value })} /></Field>
          <Field label="Analito"><Input aria-label="Analito" placeholder="ferritina" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Valor"><Input aria-label="Valor" type="number" step="0.01" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></Field>
          <Field label="Unidade"><Input aria-label="Unidade" placeholder="ng/mL" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></Field>
          <Field label="Ref. mín."><Input aria-label="Referência mínima" type="number" step="0.01" value={form.referenceMin} onChange={(e) => setForm({ ...form, referenceMin: e.target.value })} /></Field>
          <Field label="Ref. máx."><Input aria-label="Referência máxima" type="number" step="0.01" value={form.referenceMax} onChange={(e) => setForm({ ...form, referenceMax: e.target.value })} /></Field>
          <Field label="Meta mín."><Input aria-label="Meta mínima" type="number" step="0.01" value={form.targetMin} onChange={(e) => setForm({ ...form, targetMin: e.target.value })} /></Field>
          <Field label="Meta máx."><Input aria-label="Meta máxima" type="number" step="0.01" value={form.targetMax} onChange={(e) => setForm({ ...form, targetMax: e.target.value })} /></Field>
        </div>
        <div className="mt-4"><Button onClick={() => add.mutate()} disabled={add.isPending || !form.name || !form.value}>Registrar exame</Button></div>
      </div>
      {list.isPending ? <LoadingState rows={2} /> : list.isError ? <ErrorState description={describeApiError(list.error)} onRetry={() => void list.refetch()} /> : list.data.items.length === 0 ? (
        <EmptyState title="Sem exames" description="Registre um exame para ver as faixas e alertas." />
      ) : (
        list.data.items.map((exam) => (
          <article key={exam.id} className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">{exam.labName ?? "Exame"} · {new Date(exam.collectedAt).toLocaleDateString("pt-BR")}</p>
              <span className={pill}>{exam.source}</span>
            </div>
            <table className="mt-3 w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-1">Analito</th><th className="py-1">Valor</th><th className="py-1">Faixa</th><th className="py-1">Status</th></tr></thead>
              <tbody>
                {exam.analytes.map((a) => (
                  <tr key={a.id}>
                    <td className="py-1.5">{a.label ?? a.name}</td>
                    <td className="py-1.5">{a.value} {a.unit ?? ""}</td>
                    <td className="py-1.5 text-xs text-muted-foreground">{a.referenceMin != null ? `${a.referenceMin}–${a.referenceMax ?? "…"}` : "—"}</td>
                    <td className={cn("py-1.5 text-xs font-medium", a.critical ? "text-destructive" : a.status === "in_target" || a.status === "in_reference" ? "text-emerald-700" : "text-amber-700")}>
                      {EXAM_STATUS_LABELS[a.status] ?? a.status}{a.critical ? " · crítico" : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </article>
        ))
      )}
    </div>
  );
}

function PrescriptionsSection({ pid }: { pid: string }) {
  const invalidate = useInvalidate();
  const list = useQuery({
    queryKey: [...KEY, "prescriptions", pid],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/prescriptions", { params: { path: { patientContactId: pid } }, signal })),
  });
  const [form, setForm] = useState({ kind: "simple", name: "", dose: "", frequency: "", notes: "" });
  const [override, setOverride] = useState<Record<string, string>>({});
  const add = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/v1/clinical/patients/{patientContactId}/prescriptions", {
          params: { path: { patientContactId: pid } },
          body: { kind: form.kind as "simple" | "controlled" | "compounded" | "supplement", items: [{ name: form.name, dose: form.dose || undefined, frequency: form.frequency || undefined }], notes: form.notes || undefined },
        }),
      ),
    onSuccess: () => {
      setForm({ ...form, name: "", dose: "", frequency: "", notes: "" });
      invalidate();
      toast.success("Receita criada como rascunho. Confira os alertas antes de assinar.");
    },
    onError: (e) => toast.error("Não foi possível criar a receita", { description: actionErrorMessage(e) }),
  });
  const sign = useMutation({
    mutationFn: (v: { id: string; overrideReason?: string }) =>
      unwrap(api.POST("/v1/clinical/prescriptions/{id}/sign", { params: { path: { id: v.id } }, body: v.overrideReason ? { overrideReason: v.overrideReason } : {} })),
    onSuccess: () => {
      invalidate();
      toast.success("Receita assinada.");
    },
    onError: (e) => toast.error("Assinatura bloqueada", { description: actionErrorMessage(e) }),
  });
  return (
    <div className="space-y-4">
      <div className={card}>
        <h3 className="font-sans text-[15px] font-semibold">Nova receita</h3>
        <p className="mt-1 text-xs text-muted-foreground">O motor de segurança confere alergias, interações e ajustes antes da assinatura.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Tipo">
            <select aria-label="Tipo de receita" className="h-9 w-full rounded-md border bg-card px-2 text-sm" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              {PRESCRIPTION_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
          </Field>
          <Field label="Item"><Input aria-label="Item da receita" placeholder="Ex.: Vitamina D" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Dose"><Input aria-label="Dose" placeholder="2000 UI" value={form.dose} onChange={(e) => setForm({ ...form, dose: e.target.value })} /></Field>
          <Field label="Posologia"><Input aria-label="Posologia" placeholder="1x ao dia" value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })} /></Field>
        </div>
        <div className="mt-4"><Button onClick={() => add.mutate()} disabled={add.isPending || !form.name}>Criar receita</Button></div>
      </div>
      {list.isPending ? <LoadingState rows={2} /> : list.isError ? <ErrorState description={describeApiError(list.error)} onRetry={() => void list.refetch()} /> : list.data.items.length === 0 ? (
        <EmptyState title="Sem receitas" description="Crie uma receita para este paciente." />
      ) : (
        list.data.items.map((rx) => {
          const severe = rx.safetyAlerts.some((a) => a.severity === "severe");
          return (
            <article key={rx.id} className={card}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">{PRESCRIPTION_KINDS.find((k) => k.value === rx.kind)?.label ?? rx.kind} · {formatListTime(rx.createdAt)}</p>
                <span className={cn("rounded-md px-2 py-0.5 text-xs", rx.status === "signed" ? "bg-emerald-500/10 text-emerald-700" : rx.status === "cancelled" ? "bg-muted text-muted-foreground" : "bg-amber-500/10 text-amber-700")}>
                  {rx.status === "signed" ? "Assinada" : rx.status === "cancelled" ? "Cancelada" : "Rascunho"}
                </span>
              </div>
              <ul className="mt-2 space-y-1 text-sm">
                {rx.items.map((item, i) => (
                  <li key={i}><span className="font-medium">{item.name}</span>{item.dose ? ` — ${item.dose}` : ""}{item.frequency ? ` · ${item.frequency}` : ""}</li>
                ))}
              </ul>
              {rx.safetyAlerts.length ? (
                <ul role="alert" className="mt-3 space-y-1 rounded-lg bg-destructive/5 px-3 py-2 text-xs text-destructive">
                  {rx.safetyAlerts.map((a, i) => <li key={i}>{a.severity === "severe" ? "Grave: " : "Atenção: "}{a.message}</li>)}
                </ul>
              ) : null}
              {rx.status === "signed" ? (
                <p className="mt-2 text-xs text-muted-foreground">Assinada em {rx.signedAt ? formatListTime(rx.signedAt) : "—"} · código de verificação <code>{rx.verificationCode}</code></p>
              ) : rx.status === "draft" ? (
                <div className="mt-3 space-y-2">
                  {severe ? (
                    <Input aria-label="Justificativa para assinar mesmo assim" placeholder="Justificativa obrigatória para alerta grave" value={override[rx.id] ?? ""} onChange={(e) => setOverride({ ...override, [rx.id]: e.target.value })} />
                  ) : null}
                  <Button size="sm" disabled={sign.isPending || (severe && !(override[rx.id] ?? "").trim())} onClick={() => sign.mutate({ id: rx.id, overrideReason: severe ? override[rx.id] : undefined })}>
                    {severe ? "Assinar com justificativa" : "Assinar receita"}
                  </Button>
                </div>
              ) : null}
            </article>
          );
        })
      )}
    </div>
  );
}

function AlertsSection() {
  const invalidate = useInvalidate();
  const list = useQuery({
    queryKey: [...KEY, "alerts"],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/check-in-alerts", { signal })),
  });
  const handle = useMutation({
    mutationFn: (id: string) => unwrap(api.POST("/v1/clinical/check-in-alerts/{id}/handle", { params: { path: { id } } })),
    onSuccess: () => {
      invalidate();
      toast.success("Alerta marcado como tratado.");
    },
    onError: (e) => toast.error("Não foi possível atualizar o alerta", { description: actionErrorMessage(e) }),
  });
  if (list.isPending) return <LoadingState rows={2} />;
  if (list.isError) return <ErrorState description={describeApiError(list.error)} onRetry={() => void list.refetch()} />;
  if (list.data.items.length === 0) return <EmptyState title="Sem alertas clínicos" description="Nenhum check-in semanal pede atenção médica agora." />;
  return (
    <div className="space-y-3">
      {list.data.items.map((a) => (
        <article key={a.id} className={card}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{a.contactName ?? "Paciente"} · semana de {new Date(a.weekStart).toLocaleDateString("pt-BR")}</p>
              <p className="mt-1 text-xs text-muted-foreground">Energia {a.energy}/5 · Sono {a.sleep}/5 · Estresse {a.stress}/5 · Recuperação {a.recovery}/5 · Adesão {a.adherence}/5</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => handle.mutate(a.id)} disabled={handle.isPending}>Marcar como tratado</Button>
          </div>
          {a.notes ? <p className="mt-2 text-sm">{a.notes}</p> : null}
        </article>
      ))}
    </div>
  );
}

function ReportsSection({ pid }: { pid: string }) {
  const invalidate = useInvalidate();
  const list = useQuery({
    queryKey: [...KEY, "reports", pid],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/reports", { params: { path: { patientContactId: pid } }, signal })),
  });
  const [form, setForm] = useState({ title: "", summary: "", focus90Days: "", publish: true });
  const add = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/v1/clinical/patients/{patientContactId}/reports", {
          params: { path: { patientContactId: pid } },
          body: { title: form.title, summary: form.summary, focus90Days: form.focus90Days || undefined, publish: form.publish },
        }),
      ),
    onSuccess: (r) => {
      setForm({ ...form, title: "", summary: "", focus90Days: "" });
      invalidate();
      toast.success(r.status === "published" ? "Relatório publicado no portal do paciente." : "Relatório salvo como rascunho.");
    },
    onError: (e) => toast.error("Não foi possível salvar o relatório", { description: actionErrorMessage(e) }),
  });
  return (
    <div className="space-y-4">
      <div className={card}>
        <h3 className="font-sans text-[15px] font-semibold">Relatório em linguagem acessível</h3>
        <p className="mt-1 text-xs text-muted-foreground">Publicar exige ao menos um prontuário validado. Rascunhos e notas privadas nunca aparecem no portal.</p>
        <div className="mt-3 space-y-3">
          <Field label="Título"><Input aria-label="Título do relatório" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="Resumo para o paciente"><Textarea aria-label="Resumo do relatório" rows={3} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></Field>
          <Field label="Foco dos próximos 90 dias"><Textarea aria-label="Foco dos próximos 90 dias" rows={2} value={form.focus90Days} onChange={(e) => setForm({ ...form, focus90Days: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-primary" checked={form.publish} onChange={(e) => setForm({ ...form, publish: e.target.checked })} />
            Publicar no portal do paciente
          </label>
          <Button onClick={() => add.mutate()} disabled={add.isPending || !form.title || !form.summary}>Salvar relatório</Button>
        </div>
      </div>
      {list.isPending ? <LoadingState rows={2} /> : list.isError ? <ErrorState description={describeApiError(list.error)} onRetry={() => void list.refetch()} /> : list.data.items.length === 0 ? null : (
        list.data.items.map((r) => (
          <article key={r.id} className={card}>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold">{r.title}</p>
              <span className={cn("rounded-md px-2 py-0.5 text-xs", r.status === "published" ? "bg-emerald-500/10 text-emerald-700" : "bg-amber-500/10 text-amber-700")}>{r.status === "published" ? "Publicado" : "Rascunho"}</span>
            </div>
            <p className="mt-2 text-sm">{r.summary}</p>
            {r.focus90Days ? <p className="mt-1 text-xs text-muted-foreground">Próximos 90 dias: {r.focus90Days}</p> : null}
          </article>
        ))
      )}
    </div>
  );
}

function AiAnalysisSection({ pid }: { pid: string }) {
  const invalidate = useInvalidate();
  const list = useQuery({
    queryKey: [...KEY, "ai", pid],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/ai-analyses", { params: { path: { patientContactId: pid } }, signal })),
  });
  const [focus, setFocus] = useState("");
  const evolution = useQuery({
    queryKey: [...KEY, "evolution", pid],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/evolution", { params: { path: { patientContactId: pid } }, signal })),
  });
  const genEvolution = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/clinical/patients/{patientContactId}/evolution", { params: { path: { patientContactId: pid } } })),
    onSuccess: () => {
      invalidate();
      toast.success("Leitura de evolução gerada com IA.");
    },
    onError: (e) => toast.error("Não foi possível gerar a leitura de evolução", { description: actionErrorMessage(e) }),
  });
  const analyze = useMutation({
    mutationFn: () =>
      unwrap(api.POST("/v1/clinical/patients/{patientContactId}/ai-analysis", { params: { path: { patientContactId: pid } }, body: { focus: focus.trim() || undefined } })),
    onSuccess: () => {
      setFocus("");
      invalidate();
      toast.success("Análise de IA gerada. O profissional valida cada conclusão.");
    },
    onError: (e) => toast.error("Não foi possível gerar a análise com IA", { description: actionErrorMessage(e) }),
  });
  return (
    <div className="space-y-4">
      <div className={card}>
        <h3 className="font-sans text-[15px] font-semibold">Análise de IA do mapa integrado</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          A IA lê consultas, prontuários de toda a equipe, composição corporal, exames, alergias, receitas e check-ins (sem notas privadas nem telefone/e-mail) e sugere tendências, alertas e próximos passos. Apoio à decisão: quem valida é o profissional.
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="min-w-64 flex-1">
            <Field label="Foco da análise (opcional)">
              <Input aria-label="Foco da análise" placeholder="Ex.: correlacionar sono, adesão e exames" value={focus} onChange={(e) => setFocus(e.target.value)} />
            </Field>
          </div>
          <Button onClick={() => analyze.mutate()} disabled={analyze.isPending}>{analyze.isPending ? "Analisando…" : "Analisar com IA"}</Button>
        </div>
      </div>
      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-sans text-[15px] font-semibold">Trilha de evolução lida pela IA</h3>
            <p className="mt-1 text-xs text-muted-foreground">Gerada automaticamente a cada check-in ou sob demanda: o que melhorou, o que piorou e o que exige atenção.</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => genEvolution.mutate()} disabled={genEvolution.isPending}>{genEvolution.isPending ? "Gerando…" : "Gerar leitura de evolução agora"}</Button>
        </div>
        {evolution.isPending ? <LoadingState rows={1} /> : evolution.isError ? <ErrorState description={describeApiError(evolution.error)} onRetry={() => void evolution.refetch()} /> : evolution.data.items.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Nenhuma leitura de evolução ainda.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {evolution.data.items.map((ev) => (
              <li key={ev.id} className="rounded-xl border px-3 py-2.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">{ev.source === "check_in" ? "Check-in semanal" : ev.source === "exam" ? "Exame" : ev.source === "measurement" ? "Medida corporal" : "Sob demanda"} · {formatListTime(ev.createdAt)}</span>
                  <span className={pill}>{ev.model}</span>
                </div>
                <p className="mt-1.5">{ev.analysis.summary}</p>
                {ev.analysis.alerts.map((al, i) => (
                  <p key={i} className={cn("mt-1 text-xs", al.level === "critical" ? "text-destructive" : al.level === "warning" ? "text-amber-800" : "text-muted-foreground")}>{ALERT_LEVEL_LABELS[al.level] ?? al.level}: {al.text}</p>
                ))}
              </li>
            ))}
          </ul>
        )}
      </div>
      {list.isPending ? <LoadingState rows={2} /> : list.isError ? <ErrorState description={describeApiError(list.error)} onRetry={() => void list.refetch()} /> : list.data.items.length === 0 ? (
        <EmptyState title="Nenhuma análise gerada ainda" description="Peça uma análise integrada para este paciente." />
      ) : (
        list.data.items.map((a) => (
          <article key={a.id} className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">Análise de IA · {formatListTime(a.createdAt)}</p>
              <span className={pill}>{a.model}{a.requestedSpecialty ? ` · ${SPECIALTY_LABELS[a.requestedSpecialty] ?? a.requestedSpecialty}` : ""}</span>
            </div>
            {a.focus ? <p className="mt-1 text-xs text-muted-foreground">Foco: {a.focus}</p> : null}
            <p className="mt-3 text-sm whitespace-pre-line">{a.analysis.summary}</p>
            {a.analysis.alerts.length ? (
              <ul className="mt-3 space-y-1">
                {a.analysis.alerts.map((al, i) => (
                  <li key={i} className={cn("rounded-lg px-3 py-1.5 text-xs", al.level === "critical" ? "bg-destructive/10 text-destructive" : al.level === "warning" ? "bg-amber-500/10 text-amber-800" : "bg-muted text-muted-foreground")}>
                    {ALERT_LEVEL_LABELS[al.level] ?? al.level}: {al.text}
                  </li>
                ))}
              </ul>
            ) : null}
            {a.analysis.trends.length ? (
              <div className="mt-3"><p className="text-xs font-semibold text-muted-foreground">Tendências</p><ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{a.analysis.trends.map((t, i) => <li key={i}>{t}</li>)}</ul></div>
            ) : null}
            {a.analysis.suggestedQuestions.length ? (
              <div className="mt-3"><p className="text-xs font-semibold text-muted-foreground">Perguntas para a próxima consulta</p><ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{a.analysis.suggestedQuestions.map((t, i) => <li key={i}>{t}</li>)}</ul></div>
            ) : null}
            {a.analysis.nextSteps.length ? (
              <div className="mt-3"><p className="text-xs font-semibold text-muted-foreground">Próximos passos</p><ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{a.analysis.nextSteps.map((t, i) => <li key={i}>{t}</li>)}</ul></div>
            ) : null}
            <p className="mt-3 text-[11px] text-muted-foreground">Apoio à decisão gerado por IA ({a.promptVersion}); não substitui julgamento clínico. Tokens: {a.tokensIn} entrada / {a.tokensOut} saída.</p>
          </article>
        ))
      )}
    </div>
  );
}

export function ClinicalPage() {
  const patients = useQuery({
    queryKey: [...KEY, "patients"],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients", { signal })),
  });
  const team = useQuery({ queryKey: [...KEY, "team"], queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/team", { signal })) });
  const [chosen, setChosen] = useState<string | null>(null);
  const current = chosen ?? patients.data?.items[0]?.id ?? null;

  return (
    <PageGuard>
      <div className="space-y-6">
        <PageHeader title="Consultório" description="Prontuário, composição corporal, exames, receitas, relatórios e análise de IA do mapa integrado do paciente." />
        {team.data?.items.length ? (
          <section aria-label="Equipe clínica" className="flex flex-wrap items-center gap-2 rounded-2xl border bg-card px-4 py-3">
            <span className="text-sm font-semibold">Equipe clínica</span>
            {team.data.items.map((m) => (
              <span key={m.id} className={pill}>
                {m.name} · {SPECIALTY_LABELS[m.specialty] ?? m.specialty}
                {m.clinicalDirector ? " · Direção clínica" : ""}
              </span>
            ))}
          </section>
        ) : null}
        {patients.isPending ? (
          <LoadingState rows={5} />
        ) : patients.isError ? (
          <ErrorState description={describeApiError(patients.error)} onRetry={() => void patients.refetch()} />
        ) : patients.data.items.length === 0 ? (
          <EmptyState title="Nenhum paciente" description="Pacientes aparecem aqui quando têm consulta ou prontuário com você." />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
            <aside aria-label="Pacientes" className="space-y-1">
              {patients.data.items.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={current === p.id}
                  onClick={() => setChosen(p.id)}
                  className={cn("w-full rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-colors", current === p.id ? "border-primary bg-sidebar-accent text-sidebar-accent-foreground" : "bg-card hover:bg-muted")}
                >
                  {p.name ?? "Sem nome"}
                </button>
              ))}
            </aside>
            {current ? (
              <div className="min-w-0">
                <h2 className="mb-3 font-heading text-xl font-semibold">{patients.data.items.find((p) => p.id === current)?.name ?? "Paciente"}</h2>
                <Tabs defaultValue="notes">
                  <TabsList>
                    <TabsTrigger value="notes">Prontuário SOAP</TabsTrigger>
                    <TabsTrigger value="body">Composição corporal</TabsTrigger>
                    <TabsTrigger value="exams">Exames</TabsTrigger>
                    <TabsTrigger value="prescriptions">Receitas</TabsTrigger>
                    <TabsTrigger value="alerts">Check-ins</TabsTrigger>
                    <TabsTrigger value="reports">Relatórios</TabsTrigger>
                    <TabsTrigger value="ai">Análise IA</TabsTrigger>
                  </TabsList>
                  <TabsContent value="notes" className="pt-3"><NotesSection key={`n-${current}`} pid={current} /></TabsContent>
                  <TabsContent value="body" className="pt-3"><BodySection key={`b-${current}`} pid={current} /></TabsContent>
                  <TabsContent value="exams" className="pt-3"><ExamsSection key={`e-${current}`} pid={current} /></TabsContent>
                  <TabsContent value="prescriptions" className="pt-3"><PrescriptionsSection key={`p-${current}`} pid={current} /></TabsContent>
                  <TabsContent value="alerts" className="pt-3"><AlertsSection /></TabsContent>
                  <TabsContent value="reports" className="pt-3"><ReportsSection key={`r-${current}`} pid={current} /></TabsContent>
                  <TabsContent value="ai" className="pt-3"><AiAnalysisSection key={`ai-${current}`} pid={current} /></TabsContent>
                </Tabs>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </PageGuard>
  );
}
