"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** Standard clinic letterhead used in every printable clinical document. */
export const CLINIC_NAME = "Minha Clínica";

export interface SoapDocumentData {
  kind: "soap";
  patientName: string;
  createdAt: string;
  validatedAt?: string | null;
  authorName: string;
  specialty: string;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  physicalExam?: string;
  hypotheses?: string[];
  icdCodes: string[];
  status: "validated" | "draft";
}

export interface PrescriptionDocumentData {
  kind: "prescription";
  patientName: string;
  kindLabel: string;
  createdAt: string;
  signedAt: string | null;
  professionalName: string;
  items: {
    name: string;
    dose?: string | null;
    frequency?: string | null;
    route?: string | null;
    quantity?: string | null;
    instructions?: string | null;
  }[];
  notes?: string | null;
  verificationCode: string | null;
  qrDataUrl: string | null;
}

export interface ReportDocumentData {
  kind: "report";
  patientName: string;
  title: string;
  summary: string;
  focus90Days: string | null;
  publishedAt: string | null;
  professionalName?: string | null;
}

export interface EvolutionReadingData {
  createdAt: string;
  source: string;
  model: string;
  analysis: {
    summary: string;
    trends: string[];
    alerts: { level: string; text: string }[];
    nextSteps: string[];
  };
}

export interface EvolutionTimelineItem {
  id: string;
  type: string;
  at: string;
  title: string;
  detail: string;
  status: string | null;
  professional: string | null;
  specialty: string | null;
}

export interface EvolutionDocumentData {
  kind: "evolution";
  patientName: string;
  generatedAt: string;
  latest: EvolutionReadingData | null;
  timeline: EvolutionTimelineItem[];
}

export interface ClinicalDocumentPrintData {
  kind: "clinical_document";
  patientName: string;
  documentKindLabel: string;
  title: string;
  body: Record<string, unknown>;
  issuedAt: string;
  status: "issued" | "cancelled";
  issuerName: string;
  issuerSpecialty: string | null;
  verificationCode: string;
  verificationUrl: string;
  qrDataUrl: string | null;
}

export type PrintableDocumentData = SoapDocumentData | PrescriptionDocumentData | ReportDocumentData | EvolutionDocumentData | ClinicalDocumentPrintData;

const SPECIALTY_LABELS: Record<string, string> = { physician: "Médico(a)", nutritionist: "Nutricionista", nurse: "Enfermeiro(a)", physiotherapist: "Fisioterapeuta" };
const ALERT_LEVEL_LABELS: Record<string, string> = { info: "Info", warning: "Atenção", critical: "Crítico" };
const TIMELINE_TYPE_LABELS: Record<string, string> = {
  appointment: "Consulta",
  clinical_note: "Prontuário",
  measurement: "Composição corporal",
  exam: "Exame",
  prescription: "Receita",
  check_in: "Check-in",
  report: "Relatório",
  evolution_ai: "IA · Evolução",
  ai_analysis: "IA · Análise",
  vital_signs: "Sinais vitais",
  specialty_assessment: "Avaliação por especialidade",
  clinical_document: "Documento clínico",
};
const DOCUMENT_FIELD_LABELS: Record<string, string> = {
  text: "Conteúdo",
  content: "Conteúdo",
  purpose: "Finalidade",
  cid: "CID-10",
  reason: "Motivo",
  days: "Dias de afastamento",
  restDays: "Dias de repouso",
  date: "Data",
  time: "Horário",
  period: "Período",
  notes: "Observações",
  observation: "Observação",
  observations: "Observações",
  specialty: "Especialidade",
  diagnosis: "Diagnóstico",
  summary: "Resumo clínico",
  priority: "Prioridade",
  conclusion: "Conclusão",
  findings: "Achados",
  impression: "Impressão",
  exams: "Exames solicitados",
  items: "Itens",
  tests: "Testes",
  instructions: "Orientações",
  description: "Descrição",
};
const PRIORITY_LABELS: Record<string, string> = { routine: "Rotina", priority: "Prioritário", urgent: "Urgente" };
const DOC_SPECIALTY_LABELS: Record<string, string> = { physician: "Médico(a)", nutritionist: "Nutricionista", nurse: "Enfermeiro(a)", physiotherapist: "Fisioterapeuta" };

function docValue(value: unknown, field?: string): string {
  if (value == null) return "—";
  if (typeof value === "string") {
    const text = value.trim();
    if (!text) return "—";
    if (field === "priority") return PRIORITY_LABELS[text] ?? text;
    if (field === "specialty") return DOC_SPECIALTY_LABELS[text] ?? text;
    return text;
  }
  if (typeof value === "number") return field === "days" || field === "restDays" ? `${value} dia(s)` : String(value);
  if (Array.isArray(value)) {
    if (value.length === 0) return "—";
    return value
      .map((item) => (typeof item === "string" ? item : item && typeof item === "object" && "name" in item ? `${String((item as { name?: unknown }).name ?? "")}${(item as { notes?: unknown }).notes ? ` (${String((item as { notes?: unknown }).notes)})` : ""}` : docValue(item)))
      .join("; ");
  }
  if (typeof value === "object") return Object.entries(value as Record<string, unknown>).map(([k, v]) => `${DOCUMENT_FIELD_LABELS[k] ?? k}: ${docValue(v, k)}`).join(" · ");
  return String(value);
}
const EVOLUTION_SOURCE_LABELS: Record<string, string> = { check_in: "Check-in semanal", exam: "Exame", measurement: "Medida corporal", manual: "Sob demanda" };

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function DocumentShell({
  title,
  subtitle,
  meta,
  footerNote,
  watermark,
  children,
}: {
  title: string;
  subtitle?: string | null;
  meta?: string | null;
  footerNote?: string;
  watermark?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative mx-auto w-full max-w-[210mm] bg-white p-1 text-[13px] leading-relaxed text-neutral-900">
      {watermark ? (
        <div className="print-watermark" aria-hidden>
          <span>{watermark}</span>
        </div>
      ) : null}
      <header className="flex items-start justify-between gap-6 border-b-2 border-neutral-900 pb-4">
        <div className="flex items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-neutral-900 text-base font-bold text-white">MC</span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-neutral-500">Documento clínico</p>
            <p className="font-heading text-[22px] font-bold leading-tight">{CLINIC_NAME}</p>
            <p className="text-[11px] text-neutral-600">Prontuário eletrônico · Cuidado integrado</p>
          </div>
        </div>
        <div className="text-right text-[11px] text-neutral-600">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-neutral-900">{title}</p>
          {subtitle ? <p>{subtitle}</p> : null}
          {meta ? <p>{meta}</p> : null}
        </div>
      </header>
      <main className="mt-5 space-y-5">{children}</main>
      <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-3 text-[10px] text-neutral-500">
        <span>Documento gerado pelo sistema · {CLINIC_NAME}</span>
        {footerNote ? <span>{footerNote}</span> : null}
      </footer>
    </div>
  );
}

function PatientStrip({ patientName, right }: { patientName: string; right?: React.ReactNode }) {
  return (
    <section className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">Paciente</p>
        <p className="text-[15px] font-semibold">{patientName}</p>
      </div>
      {right ? <div className="text-right text-[11px] text-neutral-600">{right}</div> : null}
    </section>
  );
}

function SoapBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-neutral-200 px-4 py-3 print-break-inside-avoid">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">{label}</p>
      <p className={value.trim() ? "mt-1 whitespace-pre-line" : "mt-1 italic text-neutral-500"}>{value.trim() || "Não registrado."}</p>
    </div>
  );
}

function SoapDocument({ data }: { data: SoapDocumentData }) {
  const draft = data.status === "draft";
  return (
    <DocumentShell
      title="Prontuário SOAP"
      subtitle={draft ? "RASCUNHO — não validado" : "Prontuário validado"}
      meta={`Registro: ${formatDate(data.createdAt)}`}
      watermark={draft ? "RASCUNHO" : undefined}
      footerNote={draft ? "RASCUNHO — sujeito à validação profissional" : "Prontuário clínico validado"}
    >
      <PatientStrip
        patientName={data.patientName}
        right={
          <>
            <p>Data do registro: {formatDateTime(data.createdAt)}</p>
            {!draft && data.validatedAt ? <p>Validado em: {formatDateTime(data.validatedAt)}</p> : null}
          </>
        }
      />
      <section className="space-y-3">
        <SoapBlock label="S — Subjetivo" value={data.subjective} />
        <SoapBlock label="O — Objetivo" value={data.objective} />
        <SoapBlock label="Exame físico" value={data.physicalExam ?? ""} />
        <SoapBlock label="A — Avaliação" value={data.assessment} />
        {data.hypotheses?.length ? <SoapBlock label="Hipóteses diagnósticas" value={data.hypotheses.map((h) => `• ${h}`).join("\n")} /> : null}
        <SoapBlock label="P — Plano" value={data.plan} />
      </section>
      <section className="grid grid-cols-2 gap-4 rounded-lg border border-neutral-200 px-4 py-3 text-[12px] print-break-inside-avoid">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">CID-10</p>
          <p>{data.icdCodes.length ? data.icdCodes.join(", ") : "Não informado"}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">Profissional responsável</p>
          <p className="font-medium">{data.authorName}</p>
          <p className="text-neutral-600">{data.specialty}</p>
        </div>
      </section>
      <p className="text-[11px] text-neutral-600">
        Assinatura: ______________________________________ · {data.authorName} · {data.specialty}
      </p>
    </DocumentShell>
  );
}

function PrescriptionDocument({ data }: { data: PrescriptionDocumentData }) {
  const date = data.signedAt ?? data.createdAt;
  return (
    <DocumentShell
      title="Receita"
      subtitle={data.kindLabel}
      meta={`Data: ${formatDate(date)}`}
      footerNote="Assinatura digital com código de verificação"
    >
      <PatientStrip
        patientName={data.patientName}
        right={
          <>
            <p>Data: {formatDateTime(date)}</p>
            <p>Profissional: {data.professionalName}</p>
          </>
        }
      />
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Itens prescritos</p>
        <ol className="mt-2 space-y-3">
          {data.items.map((item, index) => {
            const posology = [
              item.dose ? `Dose: ${item.dose}` : null,
              item.frequency ? `Posologia: ${item.frequency}` : null,
              item.route ? `Via: ${item.route}` : null,
              item.quantity ? `Quantidade: ${item.quantity}` : null,
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <li key={index} className="rounded-lg border border-neutral-200 px-4 py-3 print-break-inside-avoid">
                <p className="text-[14px] font-semibold">
                  {index + 1}. {item.name}
                </p>
                <p className="mt-1 text-[12px] text-neutral-700">{posology || "Posologia não informada"}</p>
                {item.instructions ? <p className="mt-1 text-[12px] text-neutral-600">{item.instructions}</p> : null}
              </li>
            );
          })}
        </ol>
      </section>
      {data.notes ? (
        <section className="rounded-lg bg-neutral-50 px-4 py-3 text-[12px] print-break-inside-avoid">
          <span className="font-semibold">Observações: </span>
          {data.notes}
        </section>
      ) : null}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-neutral-300 px-4 py-3 print-break-inside-avoid">
        <div className="space-y-1 text-[12px]">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">Verificação de autenticidade</p>
          <p>
            Código de verificação: <strong className="font-mono text-[13px]">{data.verificationCode ?? "—"}</strong>
          </p>
          <p>
            Profissional: <strong>{data.professionalName}</strong>
          </p>
          <p>Assinada em: {formatDateTime(date)}</p>
        </div>
        {data.qrDataUrl ? (
          <figure className="text-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- QR code generated locally as a data URL */}
            <img
              src={data.qrDataUrl}
              alt={`QR code do código de verificação ${data.verificationCode ?? ""}`}
              width={112}
              height={112}
              className="size-28 rounded-md border border-neutral-200"
            />
            <figcaption className="mt-1 text-[10px] text-neutral-500">QR code do código de verificação</figcaption>
          </figure>
        ) : null}
      </section>
    </DocumentShell>
  );
}

function ReportDocument({ data }: { data: ReportDocumentData }) {
  return (
    <DocumentShell
      title="Relatório ao paciente"
      subtitle={data.publishedAt ? `Publicado em ${formatDate(data.publishedAt)}` : "Relatório clínico"}
      footerNote="Relatório em linguagem acessível"
    >
      <PatientStrip
        patientName={data.patientName}
        right={
          <>
            {data.publishedAt ? <p>Publicado em: {formatDateTime(data.publishedAt)}</p> : null}
            {data.professionalName ? <p>Profissional: {data.professionalName}</p> : null}
          </>
        }
      />
      <section>
        <h2 className="font-heading text-xl font-semibold">{data.title}</h2>
        <p className="mt-3 whitespace-pre-line text-[13px] leading-relaxed">{data.summary}</p>
      </section>
      {data.focus90Days ? (
        <section className="rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3 print-break-inside-avoid">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">Foco dos próximos 90 dias</p>
          <p className="mt-1 whitespace-pre-line">{data.focus90Days}</p>
        </section>
      ) : null}
    </DocumentShell>
  );
}

function EvolutionDocument({ data }: { data: EvolutionDocumentData }) {
  const latest = data.latest;
  const level = latest
    ? latest.analysis.alerts.some((alert) => alert.level === "critical")
      ? "critical"
      : latest.analysis.alerts.some((alert) => alert.level === "warning")
        ? "warning"
        : "stable"
    : null;
  const levelLabel = level === "critical" ? "Nível crítico" : level === "warning" ? "Nível de atenção" : "Estável";
  return (
    <DocumentShell
      title="Resumo da evolução"
      subtitle={`Emitido em ${formatDate(data.generatedAt)}`}
      meta={`${data.timeline.length} evento(s) na linha do tempo`}
      footerNote="Apoio à decisão gerado por IA; o profissional valida"
    >
      <PatientStrip patientName={data.patientName} right={<p>Linha do tempo: {data.timeline.length} registro(s)</p>} />
      <section className="rounded-lg border border-neutral-300 px-4 py-3 print-break-inside-avoid">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Última leitura de evolução por IA</p>
          {level ? <span className="rounded-full border border-neutral-300 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">{levelLabel}</span> : null}
        </div>
        {latest ? (
          <>
            <p className="mt-2 text-[13px] leading-relaxed">{latest.analysis.summary}</p>
            {latest.analysis.trends.length ? (
              <div className="mt-3">
                <p className="text-[11px] font-semibold">Tendências</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[12px]">
                  {latest.analysis.trends.map((trend, index) => (
                    <li key={index}>{trend}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {latest.analysis.alerts.length ? (
              <ul className="mt-2 space-y-1 text-[12px]">
                {latest.analysis.alerts.map((alert, index) => (
                  <li key={index}>
                    <strong>{ALERT_LEVEL_LABELS[alert.level] ?? alert.level}:</strong> {alert.text}
                  </li>
                ))}
              </ul>
            ) : null}
            {latest.analysis.nextSteps.length ? (
              <p className="mt-2 text-[12px]">
                <strong>Próximos passos:</strong> {latest.analysis.nextSteps.join(" · ")}
              </p>
            ) : null}
            <p className="mt-2 text-[10px] text-neutral-500">
              {EVOLUTION_SOURCE_LABELS[latest.source] ?? latest.source} · {formatDateTime(latest.createdAt)} · Modelo: {latest.model}
            </p>
          </>
        ) : (
          <p className="mt-2 text-[12px] text-neutral-600">Nenhuma leitura de evolução por IA registrada.</p>
        )}
      </section>
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Linha do tempo do paciente</p>
        {data.timeline.length ? (
          <ol className="mt-2 space-y-2">
            {data.timeline.map((event) => (
              <li key={`${event.type}-${event.id}`} className="border-l-2 border-neutral-300 pl-3 text-[12px] print-break-inside-avoid">
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-neutral-500">
                  <span>{formatDateTime(event.at)}</span>
                  <span>· {TIMELINE_TYPE_LABELS[event.type] ?? event.type}</span>
                  {event.status ? <span>· {event.status}</span> : null}
                </div>
                <p className="font-medium">{event.title}</p>
                {event.detail ? <p className="text-neutral-600">{event.detail}</p> : null}
                {event.professional ? (
                  <p className="text-[10px] text-neutral-500">
                    {event.professional}
                    {event.specialty ? ` · ${SPECIALTY_LABELS[event.specialty] ?? event.specialty}` : ""}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-[12px] text-neutral-600">Sem eventos registrados.</p>
        )}
      </section>
    </DocumentShell>
  );
}

function ClinicalDocumentDocument({ data }: { data: ClinicalDocumentPrintData }) {
  const cancelled = data.status === "cancelled";
  const entries = Object.entries(data.body)
    .map(([key, value]) => ({ key, label: DOCUMENT_FIELD_LABELS[key] ?? key, value: docValue(value, key) }))
    .filter((entry) => entry.value !== "—");
  return (
    <DocumentShell
      title={data.documentKindLabel}
      subtitle={cancelled ? "Documento CANCELADO" : "Documento emitido"}
      meta={`Emissão: ${formatDate(data.issuedAt)}`}
      watermark={cancelled ? "CANCELADO" : undefined}
      footerNote={`Verificação pública: ${data.verificationUrl}`}
    >
      <PatientStrip
        patientName={data.patientName}
        right={
          <>
            <p>Emitido em: {formatDateTime(data.issuedAt)}</p>
            <p>
              Profissional: {data.issuerName || "Equipe clínica"}
              {data.issuerSpecialty ? ` · ${DOC_SPECIALTY_LABELS[data.issuerSpecialty] ?? data.issuerSpecialty}` : ""}
            </p>
          </>
        }
      />
      <section>
        <h2 className="font-heading text-xl font-semibold">{data.title}</h2>
        <div className="mt-3 space-y-3">
          {entries.length ? (
            entries.map((entry) => (
              <div key={entry.key} className="rounded-lg border border-neutral-200 px-4 py-3 text-[13px] print-break-inside-avoid">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">{entry.label}</p>
                <p className="mt-1 whitespace-pre-line leading-relaxed">{entry.value}</p>
              </div>
            ))
          ) : (
            <p className="text-[12px] text-neutral-600">Sem conteúdo adicional.</p>
          )}
        </div>
      </section>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-neutral-300 px-4 py-3 print-break-inside-avoid">
        <div className="min-w-0 space-y-1 text-[12px]">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">Verificação de autenticidade</p>
          <p>
            Código de verificação: <strong className="font-mono text-[13px]">{data.verificationCode}</strong>
          </p>
          <p className="break-all">Verificação pública: {data.verificationUrl}</p>
          <p>Status: {cancelled ? "Documento cancelado" : "Documento válido"}</p>
        </div>
        {data.qrDataUrl ? (
          <figure className="text-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- QR code generated locally as a data URL */}
            <img
              src={data.qrDataUrl}
              alt={`QR code de verificação do documento ${data.verificationCode}`}
              width={112}
              height={112}
              className="size-28 rounded-md border border-neutral-200"
            />
            <figcaption className="mt-1 text-[10px] text-neutral-500">Aponte a câmera para verificar</figcaption>
          </figure>
        ) : null}
      </section>
    </DocumentShell>
  );
}

/**
 * Renders the document in a dedicated print area attached to <body> (outside the app shell) and
 * triggers the browser print dialog ("Salvar como PDF"). Screen CSS hides the area; @media print
 * in globals.css shows only it.
 */
export function PrintableDocument({ data }: { data: PrintableDocumentData }) {
  useEffect(() => {
    const timer = window.setTimeout(() => window.print(), 80);
    return () => window.clearTimeout(timer);
  }, [data]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div id="print-area" className="print-area">
      {data.kind === "soap" ? <SoapDocument data={data} /> : null}
      {data.kind === "prescription" ? <PrescriptionDocument data={data} /> : null}
      {data.kind === "report" ? <ReportDocument data={data} /> : null}
      {data.kind === "evolution" ? <EvolutionDocument data={data} /> : null}
      {data.kind === "clinical_document" ? <ClinicalDocumentDocument data={data} /> : null}
    </div>,
    document.body,
  );
}

/** Only one print area stays mounted at a time across the page; printing a new document clears the previous one. */
let activeClear: (() => void) | null = null;

export function usePrintableDocument() {
  const [data, setData] = useState<PrintableDocumentData | null>(null);
  const clear = useCallback(() => setData(null), []);
  useEffect(() => {
    activeClear = clear;
    return () => {
      if (activeClear === clear) activeClear = null;
    };
  }, [clear]);
  const print = useCallback(
    (next: PrintableDocumentData) => {
      if (activeClear && activeClear !== clear) activeClear();
      activeClear = clear;
      setData({ ...next });
    },
    [clear],
  );
  return { print, printArea: data ? <PrintableDocument data={data} /> : null };
}
