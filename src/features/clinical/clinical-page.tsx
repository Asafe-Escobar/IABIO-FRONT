"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ActivityIcon,
  BellRingIcon,
  CalendarPlusIcon,
  ChevronRightIcon,
  ClipboardListIcon,
  ClipboardPlusIcon,
  FileTextIcon,
  FlaskConicalIcon,
  HeartPulseIcon,
  LayoutDashboardIcon,
  PillIcon,
  PrinterIcon,
  ScaleIcon,
  ScrollTextIcon,
  SearchIcon,
  SparklesIcon,
  StethoscopeIcon,
  UserPlusIcon,
  UserRoundIcon,
  UsersRoundIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import QRCode from "qrcode";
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
import { api, ApiError, describeApiError, unwrap } from "@/lib/api";
import type { paths } from "@/lib/api/schema";
import { ClinicalDocumentsSection } from "./clinical-documents-section";
import { ClinicalProfileSection } from "./clinical-profile-section";
import { EvolutionSection } from "./evolution-section";
import { EXAM_FILE_ACCEPT, openExamAttachment, uploadExamAttachment, validateExamFile } from "./exam-files";
import { OverviewSection, PatientHero, patientInitials } from "./overview-section";
import { usePrintableDocument } from "./printable-document";
import { SpecialtyAssessmentsSection } from "./specialty-assessments-section";
import { VitalSignsSection } from "./vital-signs-section";
import { VoiceScribe } from "./voice-scribe";
import { clinicalKeys, type ClinicalTab } from "./query-keys";
import { useInvalidate } from "./use-invalidate";
import { actionErrorMessage } from "@/features/inbox/errors";
import { formatListTime } from "@/features/inbox/format";
import { cn } from "@/lib/utils";

type ClinicalNote = paths["/v1/clinical/patients/{patientContactId}/notes"]["get"]["responses"][200]["content"]["application/json"]["items"][number];
type Prescription = paths["/v1/clinical/patients/{patientContactId}/prescriptions"]["get"]["responses"][200]["content"]["application/json"]["items"][number];
type ClinicalReport = paths["/v1/clinical/patients/{patientContactId}/reports"]["get"]["responses"][200]["content"]["application/json"]["items"][number];
type ExamExtraction = paths["/v1/clinical/exams/{examId}/ai-extract"]["post"]["responses"][200]["content"]["application/json"];
interface ProfessionalOption {
  id: string;
  name: string;
  specialty?: string;
}

const card = "rounded-2xl border bg-card p-5";
const emptyCard = "rounded-2xl border-border bg-card";

const CLINICAL_TABS: { value: ClinicalTab; label: string; icon: LucideIcon }[] = [
  { value: "overview", label: "Visão geral", icon: LayoutDashboardIcon },
  { value: "notes", label: "Prontuário SOAP", icon: ClipboardPlusIcon },
  { value: "evolution", label: "Evolução", icon: ActivityIcon },
  { value: "exams", label: "Exames", icon: FlaskConicalIcon },
  { value: "vital", label: "Sinais vitais", icon: HeartPulseIcon },
  { value: "profile", label: "Perfil clínico", icon: UserRoundIcon },
  { value: "assessments", label: "Avaliações", icon: ClipboardListIcon },
  { value: "documents", label: "Documentos", icon: ScrollTextIcon },
  { value: "body", label: "Composição", icon: ScaleIcon },
  { value: "prescriptions", label: "Receitas", icon: PillIcon },
  { value: "alerts", label: "Check-ins", icon: BellRingIcon },
  { value: "reports", label: "Relatórios", icon: FileTextIcon },
  { value: "ai", label: "Análise IA", icon: SparklesIcon },
];

/** Focuses a form field by id so empty-state CTAs land the user straight on the input. */
function focusField(id: string) {
  const el = document.getElementById(id);
  if (el instanceof HTMLElement) {
    el.scrollIntoView?.({ block: "center" });
    el.focus();
  }
}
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

function NotesSection({ pid, patientName }: { pid: string; patientName: string }) {
  const invalidate = useInvalidate();
  const { print, printArea } = usePrintableDocument();
  const notes = useQuery({
    queryKey: clinicalKeys.notes(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/notes", { params: { path: { patientContactId: pid } }, signal })),
  });
  const printNote = (note: ClinicalNote) =>
    print({
      kind: "soap",
      patientName,
      createdAt: note.createdAt,
      validatedAt: note.validatedAt,
      authorName: note.authorName ?? "Equipe clínica",
      specialty: SPECIALTY_LABELS[note.authorSpecialty ?? "physician"] ?? note.authorSpecialty ?? "Médico(a)",
      subjective: note.subjective,
      objective: note.objective,
      assessment: note.assessment,
      plan: note.plan,
      physicalExam: note.physicalExam,
      hypotheses: note.hypotheses,
      icdCodes: note.icdCodes,
      status: note.status,
    });
  const empty = { subjective: "", objective: "", assessment: "", plan: "", physicalExam: "", hypotheses: "", icdCodes: "", privateNotes: "" };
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
            physicalExam: form.physicalExam,
            assessment: form.assessment,
            plan: form.plan,
            hypotheses: form.hypotheses.split(/[,\n]/).map((h) => h.trim()).filter(Boolean),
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
        <VoiceScribe
          pid={pid}
          onUseText={(text) =>
            setForm((current) => ({
              ...current,
              subjective: current.subjective.trim() ? `${current.subjective.trim()}\n${text}` : text,
            }))
          }
        />
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Subjetivo">
            <Textarea id="soap-subjective" aria-label="Subjetivo" rows={2} value={form.subjective} onChange={(e) => setForm({ ...form, subjective: e.target.value })} />
          </Field>
          <Field label="Objetivo">
            <Textarea aria-label="Objetivo" rows={2} value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })} />
          </Field>
          <Field label="Exame físico">
            <Textarea id="soap-physical-exam" aria-label="Exame físico" rows={2} placeholder="Achados do exame físico, sinais vitais, ausculta…" value={form.physicalExam} onChange={(e) => setForm({ ...form, physicalExam: e.target.value })} />
          </Field>
          <Field label="Avaliação">
            <Textarea aria-label="Avaliação" rows={2} value={form.assessment} onChange={(e) => setForm({ ...form, assessment: e.target.value })} />
          </Field>
          <Field label="Plano">
            <Textarea aria-label="Plano" rows={2} value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })} />
          </Field>
          <Field label="Hipóteses diagnósticas (separe por vírgula)">
            <Input aria-label="Hipóteses" placeholder="Ex.: Resistência insulínica, Dislipidemia" value={form.hypotheses} onChange={(e) => setForm({ ...form, hypotheses: e.target.value })} />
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
        <EmptyState
          icon={ClipboardPlusIcon}
          title="Sem prontuários"
          description="Registre o primeiro SOAP deste paciente para começar o histórico clínico e liberar relatórios."
          action={<Button size="sm" onClick={() => focusField("soap-subjective")}>Escrever primeiro SOAP</Button>}
          className={emptyCard}
        />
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
              {note.physicalExam ? (<><dt className="text-xs text-muted-foreground">Exame físico</dt><dd>{note.physicalExam}</dd></>) : null}
              {note.assessment ? (<><dt className="text-xs text-muted-foreground">A — Avaliação</dt><dd>{note.assessment}</dd></>) : null}
              {note.hypotheses.length ? (
                <>
                  <dt className="text-xs text-muted-foreground">Hipóteses diagnósticas</dt>
                  <dd>
                    <ul className="list-disc space-y-0.5 pl-5">
                      {note.hypotheses.map((hypothesis, index) => (
                        <li key={index}>{hypothesis}</li>
                      ))}
                    </ul>
                  </dd>
                </>
              ) : null}
              {note.plan ? (<><dt className="text-xs text-muted-foreground">P — Plano</dt><dd>{note.plan}</dd></>) : null}
            </dl>
            {note.icdCodes.length ? <p className="mt-2 text-xs text-muted-foreground">CID: {note.icdCodes.join(", ")}</p> : null}
            {note.privateNotes ? <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-xs">Notas privadas: {note.privateNotes}</p> : null}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {note.status === "draft" ? (
                <Button size="sm" onClick={() => validate.mutate(note.id)} disabled={validate.isPending}>
                  Validar prontuário
                </Button>
              ) : null}
              <Button size="sm" variant="outline" onClick={() => printNote(note)}>
                <PrinterIcon aria-hidden />
                Imprimir / Salvar PDF
              </Button>
            </div>
          </article>
        ))
      )}
      {printArea}
    </div>
  );
}

function BodySection({ pid }: { pid: string }) {
  const invalidate = useInvalidate();
  const list = useQuery({
    queryKey: clinicalKeys.measurements(pid),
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
          <Field label="Peso (kg)"><Input id="measure-weight" aria-label="Peso" type="number" step="0.1" value={form.weightKg} onChange={(e) => setForm({ ...form, weightKg: e.target.value })} /></Field>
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
        <EmptyState
          icon={ScaleIcon}
          title="Sem medidas"
          description="Registre a primeira bioimpedância ou medida manual para acompanhar peso, gordura e massa magra."
          action={<Button size="sm" onClick={() => focusField("measure-weight")}>Registrar primeira medida</Button>}
          className={emptyCard}
        />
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
    queryKey: clinicalKeys.exams(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/exams", { params: { path: { patientContactId: pid } }, signal })),
  });
  const [form, setForm] = useState({ collectedAt: new Date().toISOString().slice(0, 10), labName: "", name: "", value: "", unit: "", referenceMin: "", referenceMax: "", targetMin: "", targetMax: "" });
  const [file, setFile] = useState<File | null>(null);
  const [extraction, setExtraction] = useState<{ examId: string; data: ExamExtraction } | null>(null);
  const [aiError, setAiError] = useState<{ examId: string; title: string; message: string } | null>(null);
  const extract = useMutation({
    mutationFn: (vars: { examId: string; attachmentId?: string; apply?: boolean }) =>
      unwrap(
        api.POST("/v1/clinical/exams/{examId}/ai-extract", {
          params: { path: { examId: vars.examId } },
          body: {
            ...(vars.attachmentId ? { attachmentId: vars.attachmentId } : {}),
            ...(vars.apply ? { apply: true } : {}),
          },
        }),
      ),
    onSuccess: (data, vars) => {
      setAiError(null);
      if (vars.apply) {
        setExtraction(null);
        invalidate();
        toast.success("Analitos aplicados ao exame.");
      } else {
        setExtraction({ examId: vars.examId, data });
      }
    },
    onError: (e, vars) => {
      const message = e instanceof ApiError ? actionErrorMessage(e) : e instanceof Error ? e.message : actionErrorMessage(e);
      setExtraction(null);
      if (vars.apply) {
        // 409 (already has analytes) and 422 (nothing extracted) are recoverable: refresh the exam list
        // so the UI reflects the current analytes/status, and show a friendly toast + inline state.
        setAiError({ examId: vars.examId, title: "Não foi possível aplicar a extração ao exame", message });
        invalidate();
        toast.error("Não foi possível aplicar os analitos ao exame", { description: message });
      } else {
        setAiError({ examId: vars.examId, title: "Não foi possível ler o exame com IA", message });
      }
    },
  });
  const rangeLabel = (min: number | null, max: number | null) => (min != null || max != null ? `${min ?? "…"}–${max ?? "…"}` : "—");
  const add = useMutation({
    mutationFn: async () => {
      if (file) validateExamFile(file);
      const created = await unwrap(
        api.POST("/v1/clinical/patients/{patientContactId}/exams", {
          params: { path: { patientContactId: pid } },
          body: {
            collectedAt: new Date(`${form.collectedAt}T12:00:00`).toISOString(),
            labName: form.labName || undefined,
            source: "manual",
            analytes:
              form.name && form.value
                ? [{
                    name: form.name,
                    value: Number(form.value),
                    unit: form.unit || undefined,
                    referenceMin: form.referenceMin ? Number(form.referenceMin) : undefined,
                    referenceMax: form.referenceMax ? Number(form.referenceMax) : undefined,
                    targetMin: form.targetMin ? Number(form.targetMin) : undefined,
                    targetMax: form.targetMax ? Number(form.targetMax) : undefined,
                  }]
                : [],
          },
        }),
      );
      if (file) await uploadExamAttachment("clinical", created.id, file);
      return created;
    },
    onSuccess: () => {
      setForm({ ...form, name: "", value: "", unit: "", referenceMin: "", referenceMax: "", targetMin: "", targetMax: "" });
      setFile(null);
      invalidate();
      toast.success("Exame registrado com dados reais.");
    },
    onError: (e) => toast.error("Não foi possível salvar o exame", { description: e instanceof ApiError ? actionErrorMessage(e) : e instanceof Error ? e.message : actionErrorMessage(e) }),
  });
  return (
    <div className="space-y-4">
      <div className={card}>
        <h3 className="font-sans text-[15px] font-semibold">Novo exame / analito</h3>
        <p className="mt-1 text-xs text-muted-foreground">Compara a faixa de referência do laboratório com a faixa-alvo de performance e destaca valores críticos.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Field label="Coleta"><Input aria-label="Data da coleta" type="date" value={form.collectedAt} onChange={(e) => setForm({ ...form, collectedAt: e.target.value })} /></Field>
          <Field label="Laboratório"><Input aria-label="Laboratório" value={form.labName} onChange={(e) => setForm({ ...form, labName: e.target.value })} /></Field>
          <Field label="Analito"><Input id="exam-analyte" aria-label="Analito" placeholder="ferritina" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Valor"><Input aria-label="Valor" type="number" step="0.01" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></Field>
          <Field label="Unidade"><Input aria-label="Unidade" placeholder="ng/mL" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></Field>
          <Field label="Ref. mín."><Input aria-label="Referência mínima" type="number" step="0.01" value={form.referenceMin} onChange={(e) => setForm({ ...form, referenceMin: e.target.value })} /></Field>
          <Field label="Ref. máx."><Input aria-label="Referência máxima" type="number" step="0.01" value={form.referenceMax} onChange={(e) => setForm({ ...form, referenceMax: e.target.value })} /></Field>
          <Field label="Meta mín."><Input aria-label="Meta mínima" type="number" step="0.01" value={form.targetMin} onChange={(e) => setForm({ ...form, targetMin: e.target.value })} /></Field>
          <Field label="Meta máx."><Input aria-label="Meta máxima" type="number" step="0.01" value={form.targetMax} onChange={(e) => setForm({ ...form, targetMax: e.target.value })} /></Field>
        </div>
        <div className="mt-3 space-y-1.5">
          <Label htmlFor="exam-file">Documento ou foto (opcional: PDF, JPG, PNG ou WEBP até 10 MB)</Label>
          <Input id="exam-file" type="file" accept={EXAM_FILE_ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>
        <div className="mt-4"><Button onClick={() => add.mutate()} disabled={add.isPending || !((form.name && form.value) || file)}>Registrar exame</Button></div>
      </div>
      {list.isPending ? <LoadingState rows={2} /> : list.isError ? <ErrorState description={describeApiError(list.error)} onRetry={() => void list.refetch()} /> : list.data.items.length === 0 ? (
        <EmptyState
          icon={FlaskConicalIcon}
          title="Sem exames"
          description="Registre um exame ou anexe um documento/foto para acompanhar as faixas de referência e os alertas críticos."
          action={<Button size="sm" onClick={() => focusField("exam-analyte")}>Registrar primeiro exame</Button>}
          className={emptyCard}
        />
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
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {(exam.attachments ?? []).map((a) => (
                <Button
                  key={a.id}
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void openExamAttachment("clinical", a.id).catch((err: unknown) =>
                      toast.error("Não foi possível abrir o anexo", { description: err instanceof Error ? err.message : undefined }),
                    )
                  }
                >
                  {a.fileName}
                </Button>
              ))}
              {(exam.attachments ?? []).length > 0 ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setAiError(null);
                    setExtraction(null);
                    extract.mutate({ examId: exam.id });
                  }}
                  disabled={extract.isPending}
                >
                  <SparklesIcon aria-hidden />
                  {extract.isPending && extract.variables?.examId === exam.id && !extract.variables.apply ? "Lendo…" : "Ler com IA"}
                </Button>
              ) : null}
              <label className="text-xs text-muted-foreground">
                Anexar arquivo:{" "}
                <input
                  type="file"
                  aria-label="Anexar arquivo ao exame"
                  accept={EXAM_FILE_ACCEPT}
                  className="text-xs"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    void uploadExamAttachment("clinical", exam.id, f)
                      .then(() => {
                        invalidate();
                        toast.success("Arquivo anexado ao exame.");
                      })
                      .catch((err: unknown) => toast.error("Não foi possível anexar", { description: err instanceof Error ? err.message : undefined }));
                  }}
                />
              </label>
            </div>

            {extract.isPending && extract.variables?.examId === exam.id ? (
              <div className="mt-3">
                <LoadingState rows={1} label={extract.variables.apply ? "Aplicando analitos ao exame…" : "Lendo exame com IA…"} />
              </div>
            ) : null}
            {aiError?.examId === exam.id ? (
              <ErrorState title={aiError.title} description={aiError.message} className="mt-3 py-5" />
            ) : null}
            {extraction?.examId === exam.id ? (
              <section aria-label="Prévia da extração por IA" className="mt-4 rounded-xl border border-ai-border bg-ai-summary p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">Prévia da extração por IA</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {extraction.data.analytes.length} analito(s) encontrado(s) no anexo. Revise os valores e faixas antes de aplicar ao exame.
                    </p>
                  </div>
                </div>
                {extraction.data.analytes.length ? (
                  <div className="mt-3 overflow-x-auto rounded-lg border bg-card">
                    <table className="w-full text-xs">
                      <thead className="border-b text-left text-muted-foreground">
                        <tr>
                          <th className="p-2">Analito</th>
                          <th className="p-2">Valor</th>
                          <th className="p-2">Referência</th>
                          <th className="p-2">Alvo</th>
                          <th className="p-2">Confiança</th>
                        </tr>
                      </thead>
                      <tbody>
                        {extraction.data.analytes.map((a, index) => (
                          <tr key={`${a.name}-${index}`} className="border-b last:border-0">
                            <td className="p-2 font-medium">{a.label ?? a.name}</td>
                            <td className="p-2 tabular-nums">
                              {a.value} {a.unit ?? ""}
                            </td>
                            <td className="p-2 text-muted-foreground">{rangeLabel(a.referenceMin, a.referenceMax)}</td>
                            <td className="p-2 text-muted-foreground">{rangeLabel(a.targetMin, a.targetMax)}</td>
                            <td className="p-2 tabular-nums">{a.confidence != null ? `${Math.round(a.confidence * 100)}%` : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-muted-foreground">Nenhum analito reconhecido neste anexo.</p>
                )}
                {extraction.data.notes ? <p className="mt-2 text-xs text-muted-foreground">Observações da IA: {extraction.data.notes}</p> : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => extract.mutate({ examId: exam.id, attachmentId: extraction.data.attachmentId, apply: true })}
                    disabled={extract.isPending || extraction.data.analytes.length === 0}
                  >
                    {extract.isPending ? "Aplicando…" : "Aplicar ao exame"}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setExtraction(null)} disabled={extract.isPending}>
                    Descartar
                  </Button>
                </div>
              </section>
            ) : null}
          </article>
        ))
      )}
    </div>
  );
}

function PrescriptionsSection({ pid, patientName, professionals }: { pid: string; patientName: string; professionals: ProfessionalOption[] }) {
  const invalidate = useInvalidate();
  const { print, printArea } = usePrintableDocument();
  const list = useQuery({
    queryKey: clinicalKeys.prescriptions(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/prescriptions", { params: { path: { patientContactId: pid } }, signal })),
  });
  const printPrescription = async (rx: Prescription) => {
    const verificationCode = rx.verificationCode;
    let qrDataUrl: string | null = null;
    if (verificationCode) {
      try {
        qrDataUrl = await QRCode.toDataURL(verificationCode, { margin: 1, width: 220 });
      } catch {
        qrDataUrl = null;
      }
    }
    print({
      kind: "prescription",
      patientName,
      kindLabel: PRESCRIPTION_KINDS.find((k) => k.value === rx.kind)?.label ?? rx.kind,
      createdAt: rx.createdAt,
      signedAt: rx.signedAt,
      professionalName: professionals.find((m) => m.id === rx.doctorUserId)?.name ?? "Equipe clínica",
      items: rx.items,
      notes: rx.notes,
      verificationCode,
      qrDataUrl,
    });
  };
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
          <Field label="Item"><Input id="rx-item" aria-label="Item da receita" placeholder="Ex.: Vitamina D" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Dose"><Input aria-label="Dose" placeholder="2000 UI" value={form.dose} onChange={(e) => setForm({ ...form, dose: e.target.value })} /></Field>
          <Field label="Posologia"><Input aria-label="Posologia" placeholder="1x ao dia" value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })} /></Field>
        </div>
        <div className="mt-4"><Button onClick={() => add.mutate()} disabled={add.isPending || !form.name}>Criar receita</Button></div>
      </div>
      {list.isPending ? <LoadingState rows={2} /> : list.isError ? <ErrorState description={describeApiError(list.error)} onRetry={() => void list.refetch()} /> : list.data.items.length === 0 ? (
        <EmptyState
          icon={PillIcon}
          title="Sem receitas"
          description="Crie uma receita para este paciente; o motor de segurança confere alergias e interações antes da assinatura."
          action={<Button size="sm" onClick={() => focusField("rx-item")}>Criar primeira receita</Button>}
          className={emptyCard}
        />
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
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">Assinada em {rx.signedAt ? formatListTime(rx.signedAt) : "—"} · código de verificação <code>{rx.verificationCode}</code></p>
                  <Button size="sm" variant="outline" onClick={() => void printPrescription(rx)}>
                    <PrinterIcon aria-hidden />
                    Imprimir / Salvar PDF
                  </Button>
                </div>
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
      {printArea}
    </div>
  );
}

function AlertsSection() {
  const invalidate = useInvalidate();
  const list = useQuery({
    queryKey: clinicalKeys.alerts,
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
  if (list.data.items.length === 0) {
    return (
      <EmptyState
        icon={HeartPulseIcon}
        title="Sem alertas clínicos"
        description="Nenhum check-in semanal pede atenção médica agora. Novos alertas aparecem aqui automaticamente."
        className={emptyCard}
      />
    );
  }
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

function ReportsSection({ pid, patientName, professionals }: { pid: string; patientName: string; professionals: ProfessionalOption[] }) {
  const invalidate = useInvalidate();
  const { print, printArea } = usePrintableDocument();
  const list = useQuery({
    queryKey: clinicalKeys.reports(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/reports", { params: { path: { patientContactId: pid } }, signal })),
  });
  const printReport = (report: ClinicalReport) =>
    print({
      kind: "report",
      patientName,
      title: report.title,
      summary: report.summary,
      focus90Days: report.focus90Days,
      publishedAt: report.publishedAt,
      professionalName: professionals.find((m) => m.id === report.doctorUserId)?.name ?? null,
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
          <Field label="Título"><Input id="report-title" aria-label="Título do relatório" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="Resumo para o paciente"><Textarea aria-label="Resumo do relatório" rows={3} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></Field>
          <Field label="Foco dos próximos 90 dias"><Textarea aria-label="Foco dos próximos 90 dias" rows={2} value={form.focus90Days} onChange={(e) => setForm({ ...form, focus90Days: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-primary" checked={form.publish} onChange={(e) => setForm({ ...form, publish: e.target.checked })} />
            Publicar no portal do paciente
          </label>
          <Button onClick={() => add.mutate()} disabled={add.isPending || !form.title || !form.summary}>Salvar relatório</Button>
        </div>
      </div>
      {list.isPending ? <LoadingState rows={2} /> : list.isError ? <ErrorState description={describeApiError(list.error)} onRetry={() => void list.refetch()} /> : list.data.items.length === 0 ? (
        <EmptyState
          icon={FileTextIcon}
          title="Sem relatórios"
          description="Crie um relatório em linguagem acessível para o paciente. Publique no portal quando houver ao menos um prontuário validado."
          action={<Button size="sm" onClick={() => focusField("report-title")}>Criar primeiro relatório</Button>}
          className={emptyCard}
        />
      ) : (
        list.data.items.map((r) => (
          <article key={r.id} className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">{r.title}</p>
              <span className={cn("rounded-md px-2 py-0.5 text-xs", r.status === "published" ? "bg-emerald-500/10 text-emerald-700" : "bg-amber-500/10 text-amber-700")}>{r.status === "published" ? "Publicado" : "Rascunho"}</span>
            </div>
            <p className="mt-2 text-sm">{r.summary}</p>
            {r.focus90Days ? <p className="mt-1 text-xs text-muted-foreground">Próximos 90 dias: {r.focus90Days}</p> : null}
            {r.status === "published" ? (
              <div className="mt-3">
                <Button size="sm" variant="outline" onClick={() => printReport(r)}>
                  <PrinterIcon aria-hidden />
                  Imprimir / Salvar PDF
                </Button>
              </div>
            ) : null}
          </article>
        ))
      )}
      {printArea}
    </div>
  );
}

function AiAnalysisSection({ pid }: { pid: string }) {
  const invalidate = useInvalidate();
  const list = useQuery({
    queryKey: clinicalKeys.ai(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/ai-analyses", { params: { path: { patientContactId: pid } }, signal })),
  });
  const [focus, setFocus] = useState("");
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
              <Input id="ai-focus" aria-label="Foco da análise" placeholder="Ex.: correlacionar sono, adesão e exames" value={focus} onChange={(e) => setFocus(e.target.value)} />
            </Field>
          </div>
          <Button onClick={() => analyze.mutate()} disabled={analyze.isPending}>{analyze.isPending ? "Analisando…" : "Analisar com IA"}</Button>
        </div>
      </div>
      {list.isPending ? <LoadingState rows={2} /> : list.isError ? <ErrorState description={describeApiError(list.error)} onRetry={() => void list.refetch()} /> : list.data.items.length === 0 ? (
        <EmptyState
          icon={SparklesIcon}
          title="Nenhuma análise gerada ainda"
          description="Peça uma análise integrada do mapa deste paciente: a IA sugere tendências, alertas e próximos passos para você validar."
          action={<Button size="sm" onClick={() => focusField("ai-focus")}>Gerar primeira análise</Button>}
          className={emptyCard}
        />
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

function ClinicalContent() {
  const patients = useQuery({
    queryKey: clinicalKeys.patients,
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients", { signal })),
  });
  const team = useQuery({ queryKey: clinicalKeys.team, queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/team", { signal })) });
  const [chosen, setChosen] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<ClinicalTab>("overview");
  const items = patients.data?.items ?? [];
  const current = chosen && items.some((p) => p.id === chosen) ? chosen : (items[0]?.id ?? null);
  const selected = items.find((p) => p.id === current);
  const patientName = selected?.name ?? "Paciente";
  const professionals: ProfessionalOption[] = (team.data?.items ?? []).map((member) => ({ id: member.id, name: member.name, specialty: member.specialty }));
  const term = search.trim().toLowerCase();
  const filtered = term ? items.filter((p) => (p.name ?? "").toLowerCase().includes(term)) : items;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Consultório"
        description="Visão geral do paciente, prontuário, evolução, exames, receitas e análise de IA em um só lugar."
      />
      {team.data?.items.length ? (
        <section aria-label="Equipe clínica" className="flex flex-wrap items-center gap-2 rounded-2xl border bg-card px-4 py-3">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <UsersRoundIcon className="size-4 text-muted-foreground" aria-hidden />
            Equipe clínica
          </span>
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
      ) : items.length === 0 ? (
        <EmptyState
          icon={StethoscopeIcon}
          title="Nenhum paciente no Consultório ainda"
          description={
            <>
              Pacientes aparecem aqui depois que você cadastra a pessoa em <strong>Pacientes</strong> e agenda uma consulta em{" "}
              <strong>Agenda</strong>. A partir daí este espaço reúne visão geral, prontuário, exames e evolução.
            </>
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild>
                <Link href="/patients">
                  <UserPlusIcon aria-hidden />
                  Cadastrar paciente
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/agenda">
                  <CalendarPlusIcon aria-hidden />
                  Abrir Agenda
                </Link>
              </Button>
            </div>
          }
          className="rounded-2xl border-border bg-card px-6 py-16"
        />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside aria-label="Pacientes" className="rounded-2xl border bg-card p-3 shadow-xs lg:sticky lg:top-4">
            <div className="flex items-center justify-between gap-2 px-1 pb-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Pacientes</h2>
              <span className={pill}>{items.length}</span>
            </div>
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                aria-label="Buscar paciente no Consultório"
                placeholder="Buscar por nome…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 pl-8 pr-8"
              />
              {search ? (
                <button
                  type="button"
                  aria-label="Limpar busca"
                  onClick={() => setSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                >
                  <XIcon className="size-3.5" aria-hidden />
                </button>
              ) : null}
            </div>
            {filtered.length === 0 ? (
              <div className="mt-3 rounded-xl border border-dashed p-3 text-center text-xs text-muted-foreground">
                <p>Nenhum paciente encontrado para “{search.trim()}”.</p>
                <Button size="sm" variant="ghost" className="mt-1" onClick={() => setSearch("")}>
                  Ver todos os pacientes
                </Button>
              </div>
            ) : (
              <div className="mt-2 max-h-[26rem] space-y-1 overflow-y-auto pr-1">
                {filtered.map((p) => {
                  const active = current === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setChosen(p.id)}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left text-sm font-medium transition-colors",
                        active
                          ? "border-primary/40 bg-primary/10 text-foreground shadow-xs ring-1 ring-primary/20"
                          : "border-transparent bg-card hover:bg-muted/60",
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                          active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                        )}
                      >
                        {patientInitials(p.name)}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{p.name ?? "Sem nome"}</span>
                      <ChevronRightIcon className={cn("size-4 shrink-0", active ? "text-primary" : "text-muted-foreground/50")} aria-hidden />
                    </button>
                  );
                })}
              </div>
            )}
            <div className="mt-3 border-t pt-3">
              <Button asChild variant="outline" size="sm" className="w-full justify-center">
                <Link href="/patients">
                  <UserPlusIcon aria-hidden />
                  Cadastrar paciente
                </Link>
              </Button>
            </div>
          </aside>
          {selected && current ? (
            <div className="min-w-0 space-y-4">
              <PatientHero pid={current} name={patientName} onNavigate={setTab} />
              <Tabs value={tab} onValueChange={(value) => setTab(value as ClinicalTab)}>
                <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 rounded-2xl border bg-card p-1.5 shadow-xs group-data-horizontal/tabs:h-auto">
                  {CLINICAL_TABS.map(({ value, label, icon: Icon }) => (
                    <TabsTrigger
                      key={value}
                      value={value}
                      className="h-9 flex-none rounded-xl px-3 data-active:bg-primary data-active:text-primary-foreground data-active:shadow-sm dark:data-active:bg-primary dark:data-active:text-primary-foreground"
                    >
                      <Icon className="size-4" aria-hidden />
                      {label}
                    </TabsTrigger>
                  ))}
                </TabsList>
                <TabsContent value="overview" className="pt-1">
                  <OverviewSection key={`ov-${current}`} pid={current} onNavigate={setTab} />
                </TabsContent>
                <TabsContent value="notes" className="pt-1">
                  <NotesSection key={`n-${current}`} pid={current} patientName={patientName} />
                </TabsContent>
                <TabsContent value="evolution" className="pt-1">
                  <EvolutionSection key={`ev-${current}`} pid={current} patientName={patientName} onNavigate={setTab} />
                </TabsContent>
                <TabsContent value="exams" className="pt-1"><ExamsSection key={`e-${current}`} pid={current} /></TabsContent>
                <TabsContent value="vital" className="pt-1"><VitalSignsSection key={`vs-${current}`} pid={current} /></TabsContent>
                <TabsContent value="profile" className="pt-1"><ClinicalProfileSection key={`cp-${current}`} pid={current} /></TabsContent>
                <TabsContent value="assessments" className="pt-1">
                  <SpecialtyAssessmentsSection key={`sa-${current}`} pid={current} professionals={professionals} />
                </TabsContent>
                <TabsContent value="documents" className="pt-1">
                  <ClinicalDocumentsSection key={`doc-${current}`} pid={current} patientName={patientName} professionals={professionals} />
                </TabsContent>
                <TabsContent value="body" className="pt-1"><BodySection key={`b-${current}`} pid={current} /></TabsContent>
                <TabsContent value="prescriptions" className="pt-1">
                  <PrescriptionsSection key={`p-${current}`} pid={current} patientName={patientName} professionals={professionals} />
                </TabsContent>
                <TabsContent value="alerts" className="pt-1"><AlertsSection /></TabsContent>
                <TabsContent value="reports" className="pt-1">
                  <ReportsSection key={`r-${current}`} pid={current} patientName={patientName} professionals={professionals} />
                </TabsContent>
                <TabsContent value="ai" className="pt-1"><AiAnalysisSection key={`ai-${current}`} pid={current} /></TabsContent>
              </Tabs>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

export function ClinicalPage() {
  return (
    <PageGuard>
      <ClinicalContent />
    </PageGuard>
  );
}
