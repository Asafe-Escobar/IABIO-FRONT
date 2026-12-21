"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { BanIcon, FileTextIcon, PrinterIcon, QrCodeIcon } from "lucide-react";
import QRCode from "qrcode";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, describeApiError, unwrap } from "@/lib/api";
import type { paths } from "@/lib/api/schema";
import { actionErrorMessage } from "@/features/inbox/errors";
import { cn } from "@/lib/utils";

import { bodyEntries, DOCUMENT_DEFAULT_TITLES, DOCUMENT_KINDS, DOCUMENT_KIND_LABELS, DOCUMENT_STATUS_LABELS } from "./clinical-labels";
import { usePrintableDocument } from "./printable-document";
import { clinicalKeys } from "./query-keys";
import { useInvalidate } from "./use-invalidate";

type ClinicalDocument = paths["/v1/clinical/patients/{patientContactId}/documents"]["get"]["responses"][200]["content"]["application/json"]["items"][number];
type DocumentKind = ClinicalDocument["kind"];

interface ProfessionalOption {
  id: string;
  name: string;
  specialty?: string;
}

const card = "rounded-2xl border bg-card p-5";
const emptyCard = "rounded-2xl border-border bg-card";
const selectClass = "h-9 w-full rounded-md border bg-card px-2 text-sm";

interface DocField {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "date" | "select";
  placeholder?: string;
  options?: { value: string; label: string }[];
  wide?: boolean;
}

const DOCUMENT_FIELDS: Record<DocumentKind, DocField[]> = {
  medical_certificate: [
    { key: "days", label: "Dias de afastamento", type: "number", placeholder: "Ex.: 3" },
    { key: "cid", label: "CID-10 (opcional)", type: "text", placeholder: "Ex.: E88.8" },
    { key: "purpose", label: "Finalidade", type: "text", placeholder: "Ex.: apresentação ao empregador" },
    { key: "text", label: "Conteúdo do atestado", type: "textarea", placeholder: "Texto do atestado médico…", wide: true },
    { key: "notes", label: "Observações do documento", type: "text", placeholder: "Opcional", wide: true },
  ],
  attendance_declaration: [
    { key: "date", label: "Data de comparecimento", type: "date" },
    { key: "period", label: "Período de comparecimento", type: "select", options: [{ value: "", label: "Selecione" }, { value: "Manhã", label: "Manhã" }, { value: "Tarde", label: "Tarde" }, { value: "Noite", label: "Noite" }] },
    { key: "purpose", label: "Finalidade da declaração", type: "text", placeholder: "Ex.: apresentação ao empregador", wide: true },
    { key: "text", label: "Conteúdo da declaração", type: "textarea", placeholder: "Texto da declaração de comparecimento…", wide: true },
    { key: "notes", label: "Observações do documento", type: "text", placeholder: "Opcional", wide: true },
  ],
  referral: [
    { key: "specialty", label: "Especialidade de destino", type: "text", placeholder: "Ex.: Cardiologia" },
    {
      key: "priority",
      label: "Prioridade do encaminhamento",
      type: "select",
      options: [
        { value: "", label: "Selecione" },
        { value: "routine", label: "Rotina" },
        { value: "priority", label: "Prioritário" },
        { value: "urgent", label: "Urgente" },
      ],
    },
    { key: "diagnosis", label: "Diagnóstico do encaminhamento", type: "text", placeholder: "Opcional" },
    { key: "cid", label: "CID-10 do encaminhamento", type: "text", placeholder: "Opcional" },
    { key: "reason", label: "Motivo do encaminhamento", type: "textarea", placeholder: "Motivo e resumo clínico…", wide: true },
    { key: "notes", label: "Observações do documento", type: "text", placeholder: "Opcional", wide: true },
  ],
  medical_report: [
    { key: "summary", label: "Resumo do laudo", type: "textarea", placeholder: "Resumo clínico do caso…", wide: true },
    { key: "findings", label: "Achados do laudo", type: "textarea", placeholder: "Achados de exame e avaliação…", wide: true },
    { key: "conclusion", label: "Conclusão do laudo", type: "textarea", placeholder: "Conclusão médica…", wide: true },
    { key: "cid", label: "CID-10 do laudo", type: "text", placeholder: "Opcional" },
    { key: "notes", label: "Observações do documento", type: "text", placeholder: "Opcional" },
  ],
  exam_request: [
    { key: "exams", label: "Exames solicitados", type: "textarea", placeholder: "Um exame por linha. Ex.: Hemograma completo", wide: true },
    { key: "reason", label: "Motivo da solicitação", type: "text", placeholder: "Indicação clínica", wide: true },
    { key: "cid", label: "CID-10 da solicitação", type: "text", placeholder: "Opcional" },
    { key: "instructions", label: "Orientações da solicitação", type: "text", placeholder: "Ex.: jejum de 8 horas", wide: true },
    { key: "notes", label: "Observações do documento", type: "text", placeholder: "Opcional", wide: true },
  ],
};

function documentBody(kind: DocumentKind, values: Record<string, string>): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  for (const field of DOCUMENT_FIELDS[kind]) {
    const raw = (values[field.key] ?? "").trim();
    if (!raw) continue;
    if (field.key === "days") {
      const parsed = Number.parseInt(raw, 10);
      if (Number.isFinite(parsed)) body[field.key] = parsed;
    } else if (field.key === "exams") {
      const list = raw.split(/\n|;/).map((s) => s.trim()).filter(Boolean);
      if (list.length) body[field.key] = list;
    } else {
      body[field.key] = raw;
    }
  }
  return body;
}

export function ClinicalDocumentsSection({ pid, patientName, professionals }: { pid: string; patientName: string; professionals: ProfessionalOption[] }) {
  const invalidate = useInvalidate();
  const { print, printArea } = usePrintableDocument();
  const [kind, setKind] = useState<DocumentKind>("medical_certificate");
  const [title, setTitle] = useState(DOCUMENT_DEFAULT_TITLES.medical_certificate ?? "Atestado médico");
  const [values, setValues] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const list = useQuery({
    queryKey: clinicalKeys.documents(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/documents", { params: { path: { patientContactId: pid } }, signal })),
  });

  const emit = useMutation({
    mutationFn: () => {
      const body = documentBody(kind, values);
      return unwrap(
        api.POST("/v1/clinical/patients/{patientContactId}/documents", {
          params: { path: { patientContactId: pid } },
          body: { kind, title: title.trim(), body },
        }),
      );
    },
    onSuccess: () => {
      setValues({});
      setTitle(DOCUMENT_DEFAULT_TITLES[kind] ?? "");
      setFormError(null);
      invalidate();
      toast.success("Documento emitido com código de verificação para QR.");
    },
    onError: (e) => {
      setFormError(actionErrorMessage(e));
      toast.error("Não foi possível emitir o documento", { description: actionErrorMessage(e) });
    },
  });

  const cancel = useMutation({
    mutationFn: (id: string) => unwrap(api.POST("/v1/clinical/documents/{id}/cancel", { params: { path: { id } } })),
    onSuccess: () => {
      invalidate();
      toast.success("Documento cancelado.");
    },
    onError: (e) => toast.error("Não foi possível cancelar o documento", { description: actionErrorMessage(e) }),
  });

  const changeKind = (next: DocumentKind) => {
    setKind(next);
    setTitle(DOCUMENT_DEFAULT_TITLES[next] ?? "");
    setValues({});
    setFormError(null);
  };

  const submit = () => {
    if (!title.trim()) {
      setFormError("Informe o título do documento.");
      return;
    }
    if (Object.keys(documentBody(kind, values)).length === 0) {
      setFormError("Preencha ao menos um campo do documento.");
      return;
    }
    setFormError(null);
    emit.mutate();
  };

  const publicUrl = (code: string) => `${window.location.origin}/verificar-documento/${encodeURIComponent(code)}`;

  const printDocument = async (doc: ClinicalDocument) => {
    const url = publicUrl(doc.verificationCode);
    let qrDataUrl: string | null = null;
    try {
      qrDataUrl = await QRCode.toDataURL(url, { margin: 1, width: 220 });
    } catch {
      qrDataUrl = null;
    }
    const professional = professionals.find((p) => p.id === doc.doctorUserId);
    print({
      kind: "clinical_document",
      patientName,
      documentKindLabel: DOCUMENT_KIND_LABELS[doc.kind] ?? doc.kind,
      title: doc.title,
      body: doc.body,
      issuedAt: doc.issuedAt,
      status: doc.status,
      issuerName: professional?.name ?? professionals[0]?.name ?? "Equipe clínica",
      issuerSpecialty: professional?.specialty ?? "physician",
      verificationCode: doc.verificationCode,
      verificationUrl: url,
      qrDataUrl,
    });
  };

  const fields = DOCUMENT_FIELDS[kind];

  return (
    <div className="space-y-4">
      <div className={card}>
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-orange-500/10 text-orange-700" aria-hidden>
            <FileTextIcon className="size-5" />
          </span>
          <div>
            <h3 className="font-sans text-[15px] font-semibold">Emitir documento clínico</h3>
            <p className="mt-1 text-xs text-muted-foreground">Atestado, declaração de comparecimento, encaminhamento, laudo ou solicitação de exames. Cada documento recebe código de verificação e QR para a consulta pública.</p>
          </div>
        </div>
        {formError ? (
          <div role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {formError}
          </div>
        ) : null}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="doc-kind">Tipo de documento</Label>
            <select id="doc-kind" aria-label="Tipo de documento" className={selectClass} value={kind} onChange={(e) => changeKind(e.target.value as DocumentKind)}>
              {DOCUMENT_KINDS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5 sm:col-span-1 lg:col-span-2">
            <Label htmlFor="doc-title">Título do documento</Label>
            <Input id="doc-title" aria-label="Título do documento" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {fields.map((field) => {
            const id = `doc-field-${field.key}`;
            const value = values[field.key] ?? "";
            const setValue = (next: string) => {
              setValues((current) => ({ ...current, [field.key]: next }));
              if (formError) setFormError(null);
            };
            return (
              <div key={field.key} className={cn("space-y-1.5", field.wide && "sm:col-span-2")}>
                <Label htmlFor={id}>{field.label}</Label>
                {field.type === "textarea" ? (
                  <Textarea id={id} aria-label={field.label} rows={3} placeholder={field.placeholder} value={value} onChange={(e) => setValue(e.target.value)} />
                ) : field.type === "select" ? (
                  <select id={id} aria-label={field.label} className={selectClass} value={value} onChange={(e) => setValue(e.target.value)}>
                    {(field.options ?? []).map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    id={id}
                    aria-label={field.label}
                    type={field.type}
                    min={field.type === "number" ? 0 : undefined}
                    max={field.type === "number" ? 365 : undefined}
                    placeholder={field.placeholder}
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                  />
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex justify-end">
          <Button onClick={submit} disabled={emit.isPending}>
            <QrCodeIcon aria-hidden />
            {emit.isPending ? "Emitindo…" : "Emitir documento"}
          </Button>
        </div>
      </div>

      {list.isPending ? (
        <LoadingState rows={2} />
      ) : list.isError ? (
        <ErrorState description={describeApiError(list.error)} onRetry={() => void list.refetch()} />
      ) : list.data.items.length === 0 ? (
        <EmptyState
          icon={FileTextIcon}
          title="Sem documentos"
          description="Emita o primeiro atestado, declaração, encaminhamento, laudo ou solicitação de exames deste paciente."
          action={<Button size="sm" onClick={() => document.getElementById("doc-title")?.focus()}>Emitir primeiro documento</Button>}
          className={emptyCard}
        />
      ) : (
        <div className="space-y-3">
          {list.data.items.map((doc) => {
            const entries = bodyEntries(doc.body);
            const cancelled = doc.status === "cancelled";
            return (
              <article key={doc.id} className={cn(card, cancelled && "opacity-80")}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-orange-500/10 px-2.5 py-0.5 text-xs font-semibold text-orange-700">{DOCUMENT_KIND_LABELS[doc.kind] ?? doc.kind}</span>
                      <span
                        className={cn(
                          "rounded-md px-2 py-0.5 text-xs",
                          cancelled ? "bg-muted text-muted-foreground" : "bg-emerald-500/10 text-emerald-700",
                        )}
                      >
                        {DOCUMENT_STATUS_LABELS[doc.status] ?? doc.status}
                      </span>
                      <span className="text-xs text-muted-foreground">{new Date(doc.issuedAt).toLocaleDateString("pt-BR")}</span>
                    </div>
                    <p className="mt-1.5 font-semibold">{doc.title}</p>
                  </div>
                </div>
                {entries.length ? (
                  <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                    {entries.map((entry) => (
                      <div key={entry.key} className={cn("rounded-xl bg-muted/40 px-3 py-2", entry.value.length > 80 && "sm:col-span-2")}>
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{entry.label}</dt>
                        <dd className="mt-0.5 whitespace-pre-line">{entry.value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    Código de verificação: <code>{doc.verificationCode}</code> ·{" "}
                    <a className="underline" href={`/verificar-documento/${encodeURIComponent(doc.verificationCode)}`} target="_blank" rel="noreferrer">
                      abrir verificação pública
                    </a>
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => void printDocument(doc)}>
                      <PrinterIcon aria-hidden />
                      Imprimir / Salvar PDF
                    </Button>
                    {!cancelled ? (
                      <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" onClick={() => cancel.mutate(doc.id)} disabled={cancel.isPending}>
                        <BanIcon aria-hidden />
                        Cancelar documento
                      </Button>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {printArea}
    </div>
  );
}
