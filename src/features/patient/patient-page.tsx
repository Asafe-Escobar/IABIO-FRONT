"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileTextIcon, PrinterIcon } from "lucide-react";
import QRCode from "qrcode";
import { useState } from "react";
import { toast } from "sonner";

import { PageGuard } from "@/components/layout/page-guard";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError, describeApiError, unwrap } from "@/lib/api";
import type { paths } from "@/lib/api/schema";
import { useCurrentUser } from "@/lib/auth/auth-provider";
import { actionErrorMessage } from "@/features/inbox/errors";
import { cn } from "@/lib/utils";
import { formatListTime } from "@/features/inbox/format";
import { DOCUMENT_KIND_LABELS, SPECIALTY_LABELS } from "@/features/clinical/clinical-labels";
import { EXAM_FILE_ACCEPT, openExamAttachment, uploadExamAttachment, validateExamFile } from "@/features/clinical/exam-files";
import { usePrintableDocument } from "@/features/clinical/printable-document";

const KEY = ["patient"] as const;
const card = "rounded-2xl border bg-card p-5";
const pill = "rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground";

const CONSENTS = [
  { kind: "data_processing", label: "Tratamento de dados pessoais (LGPD)" },
  { kind: "sensitive_data", label: "Dados sensíveis de saúde" },
  { kind: "voice_ai", label: "Gravação e uso da voz pela IA" },
  { kind: "wearables", label: "Dados de wearables (relógios, anéis)" },
] as const;
const KIND_LABELS: Record<string, string> = { simple: "Simples", controlled: "Controle especial", compounded: "Manipulada", supplement: "Suplemento" };
const TYPE_LABELS: Record<string, string> = { first_visit: "1ª consulta", return: "Retorno", bioimpedance: "Bioimpedância", other: "Consulta" };
const STATUS_LABELS: Record<string, string> = { scheduled: "Agendada", confirmed: "Confirmada", attended: "Realizada", cancelled: "Cancelada", no_show: "Faltou" };
const EXAM_STATUS: Record<string, string> = { pending_review: "Em análise pelo médico", reviewed: "Revisado" };

const SCORES = [
  { key: "energy", label: "Energia" },
  { key: "sleep", label: "Sono" },
  { key: "stress", label: "Estresse" },
  { key: "recovery", label: "Recuperação" },
  { key: "adherence", label: "Adesão ao plano" },
] as const;

function CheckInCard() {
  const qc = useQueryClient();
  const [scores, setScores] = useState({ energy: 4, sleep: 4, stress: 2, recovery: 4, adherence: 4 });
  const [notes, setNotes] = useState("");
  const [outcome, setOutcome] = useState<string | null>(null);
  const submit = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/patient/check-ins", { body: { ...scores, notes: notes || undefined } })),
    onSuccess: (r) => {
      const message =
        r.alertLevel === "clinical"
          ? "Recebemos seu check-in. Seus sinais pediram atenção e já encaminhamos ao seu médico."
          : r.alertLevel === "administrative"
            ? "Recebemos seu check-in. Seu pedido foi encaminhado à recepção."
            : "Check-in registrado. Tudo certo por aqui!";
      setOutcome(message);
      setNotes("");
      void qc.invalidateQueries({ queryKey: KEY });
    },
    onError: (e) => toast.error("Não foi possível enviar o check-in", { description: actionErrorMessage(e) }),
  });
  return (
    <section aria-labelledby="checkin-heading" className={card}>
      <h2 id="checkin-heading" className="font-sans text-[15px] font-semibold">Check-in da semana</h2>
      <p className="mt-1 text-xs text-muted-foreground">De 1 (pior) a 5 (melhor). No estresse, 5 é o pior.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-5">
        {SCORES.map((s) => (
          <div key={s.key} className="space-y-1.5">
            <Label htmlFor={`checkin-${s.key}`}>{s.label}</Label>
            <select
              id={`checkin-${s.key}`}
              className="h-9 w-full rounded-md border bg-card px-2 text-sm"
              value={scores[s.key]}
              onChange={(e) => setScores({ ...scores, [s.key]: Number(e.target.value) })}
            >
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
        ))}
      </div>
      <div className="mt-3 space-y-1.5">
        <Label htmlFor="checkin-notes">Alguma observação? (opcional)</Label>
        <Textarea id="checkin-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ex.: preciso remarcar a consulta" />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button onClick={() => submit.mutate()} disabled={submit.isPending}>Enviar check-in</Button>
        {outcome ? <p role="status" className="text-sm text-muted-foreground">{outcome}</p> : null}
      </div>
    </section>
  );
}

function ExamsCard() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: [...KEY, "exams"], queryFn: ({ signal }) => unwrap(api.GET("/v1/patient/exams", { signal })) });
  const [form, setForm] = useState({ collectedAt: new Date().toISOString().slice(0, 10), labName: "" });
  const [file, setFile] = useState<File | null>(null);
  const upload = useMutation({
    mutationFn: async () => {
      if (file) validateExamFile(file);
      const created = await unwrap(api.POST("/v1/patient/exams", { body: { collectedAt: new Date(`${form.collectedAt}T12:00:00`).toISOString(), labName: form.labName || undefined } }));
      if (file) await uploadExamAttachment("patient", created.id, file);
      return created;
    },
    onSuccess: () => {
      setForm({ ...form, labName: "" });
      setFile(null);
      toast.success("Exame enviado. Ele entra na fila de revisão do seu médico.");
      void qc.invalidateQueries({ queryKey: KEY });
    },
    onError: (e) => {
      // The exam may already exist if only the attachment failed.
      void qc.invalidateQueries({ queryKey: KEY });
      toast.error("Não foi possível enviar o exame", { description: e instanceof ApiError ? actionErrorMessage(e) : e instanceof Error ? e.message : actionErrorMessage(e) });
    },
  });
  return (
    <section aria-labelledby="exams-heading" className={card}>
      <h2 id="exams-heading" className="font-sans text-[15px] font-semibold">Meus exames</h2>
      <p className="mt-1 text-xs text-muted-foreground">Envie um exame antes do retorno para o médico revisar.</p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="space-y-1.5"><Label htmlFor="exam-date">Data da coleta</Label><Input id="exam-date" type="date" className="h-9 w-40" value={form.collectedAt} onChange={(e) => setForm({ ...form, collectedAt: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="exam-lab">Laboratório</Label><Input id="exam-lab" className="h-9 w-48" placeholder="Opcional" value={form.labName} onChange={(e) => setForm({ ...form, labName: e.target.value })} /></div>
        <div className="space-y-1.5"><Label htmlFor="exam-file">Documento ou foto</Label><Input id="exam-file" type="file" accept={EXAM_FILE_ACCEPT} className="h-9 w-56" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
        <Button onClick={() => upload.mutate()} disabled={upload.isPending}>Enviar exame</Button>
      </div>
      {list.isPending ? <LoadingState rows={2} /> : list.isError ? <ErrorState description={describeApiError(list.error)} onRetry={() => void list.refetch()} /> : list.data.items.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Nenhum exame enviado ainda.</p>
      ) : (
        <ul className="mt-4 space-y-2">
          {list.data.items.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm">
              <span>{e.labName ?? "Exame"} · {new Date(e.collectedAt).toLocaleDateString("pt-BR")}</span>
              <span className="flex flex-wrap items-center gap-2">
                {(e.attachments ?? []).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className="underline text-xs"
                    onClick={() =>
                      void openExamAttachment("patient", a.id).catch((err: unknown) =>
                        toast.error("Não foi possível abrir o anexo", { description: err instanceof Error ? err.message : undefined }),
                      )
                    }
                  >
                    {a.fileName}
                  </button>
                ))}
                <span className={pill}>{EXAM_STATUS[e.status] ?? e.status}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CareChatCard() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: [...KEY, "care-messages"], queryFn: ({ signal }) => unwrap(api.GET("/v1/patient/care-messages", { signal })) });
  const [body, setBody] = useState("");
  const send = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/patient/care-messages", { body: { body } })),
    onSuccess: () => {
      setBody("");
      void qc.invalidateQueries({ queryKey: KEY });
    },
    onError: (e) => toast.error("Não foi possível enviar a mensagem", { description: actionErrorMessage(e) }),
  });
  return (
    <section aria-labelledby="care-chat-heading" className={card}>
      <h2 id="care-chat-heading" className="font-sans text-[15px] font-semibold">Fale com a equipe</h2>
      <p className="mt-1 text-xs text-muted-foreground">Converse com a clínica por aqui: pedidos administrativos vão para a recepção e sinais clínicos para a equipe de saúde.</p>
      {list.isPending ? <LoadingState rows={2} /> : list.isError ? <ErrorState description={describeApiError(list.error)} onRetry={() => void list.refetch()} /> : (
        <ul className="mt-3 max-h-72 space-y-2 overflow-y-auto">
          {list.data.items.length === 0 ? <li className="text-sm text-muted-foreground">Nenhuma mensagem ainda. Escreva abaixo para iniciar.</li> : null}
          {list.data.items.map((m) => (
            <li key={m.id} className={cn("max-w-[85%] rounded-2xl px-3 py-2 text-sm", m.sender === "patient" ? "ml-auto bg-primary text-primary-foreground" : "bg-muted")}>
              {m.body}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 space-y-1.5">
        <Label htmlFor="care-chat-body">Mensagem para a equipe</Label>
        <Textarea id="care-chat-body" rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Ex.: preciso remarcar minha consulta" />
      </div>
      <div className="mt-3"><Button onClick={() => send.mutate()} disabled={send.isPending || !body.trim()}>Enviar mensagem</Button></div>
    </section>
  );
}

function ConsentsCard() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: [...KEY, "consents"], queryFn: ({ signal }) => unwrap(api.GET("/v1/patient/consents", { signal })) });
  const setConsent = useMutation({
    mutationFn: (v: { kind: string; granted: boolean }) => unwrap(api.PUT("/v1/patient/consents/{kind}", { params: { path: { kind: v.kind as "voice_ai" | "sensitive_data" | "wearables" | "data_processing" } }, body: { granted: v.granted } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: KEY }),
    onError: (e) => toast.error("Não foi possível atualizar o consentimento", { description: actionErrorMessage(e) }),
  });
  if (list.isPending) return <LoadingState rows={2} />;
  if (list.isError) return <ErrorState description={describeApiError(list.error)} onRetry={() => void list.refetch()} />;
  return (
    <section aria-labelledby="consents-heading" className={card}>
      <h2 id="consents-heading" className="font-sans text-[15px] font-semibold">Consentimentos</h2>
      <p className="mt-1 text-xs text-muted-foreground">Você pode conceder ou revogar cada permissão a qualquer momento.</p>
      <ul className="mt-3 divide-y">
        {CONSENTS.map((c) => {
          const granted = list.data.items.find((i) => i.kind === c.kind)?.granted ?? false;
          return (
            <li key={c.kind} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span>{c.label}</span>
              <Switch aria-label={c.label} checked={granted} onCheckedChange={(value) => setConsent.mutate({ kind: c.kind, granted: value })} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

type PatientReport = paths["/v1/patient/reports"]["get"]["responses"][200]["content"]["application/json"]["items"][number];
type PatientDocument = paths["/v1/patient/documents"]["get"]["responses"][200]["content"]["application/json"]["items"][number];

function PatientDocumentCard({ document: doc, patientName }: { document: PatientDocument; patientName: string }) {
  const { print, printArea } = usePrintableDocument();
  const printDocument = async () => {
    const verificationUrl = `${window.location.origin}/verificar-documento/${encodeURIComponent(doc.verificationCode)}`;
    let qrDataUrl: string | null = null;
    try {
      qrDataUrl = await QRCode.toDataURL(verificationUrl, { margin: 1, width: 220 });
    } catch {
      qrDataUrl = null;
    }
    print({
      kind: "clinical_document",
      patientName,
      documentKindLabel: DOCUMENT_KIND_LABELS[doc.kind] ?? doc.kind,
      title: doc.title,
      body: doc.body,
      issuedAt: doc.issuedAt,
      status: doc.status,
      issuerName: doc.issuerName || "Equipe clínica",
      issuerSpecialty: doc.specialty,
      verificationCode: doc.verificationCode,
      verificationUrl,
      qrDataUrl,
    });
  };
  return (
    <article className={card}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="rounded-full bg-orange-500/10 px-2.5 py-0.5 text-xs font-semibold text-orange-700">{DOCUMENT_KIND_LABELS[doc.kind] ?? doc.kind}</span>
          <h3 className="mt-1.5 font-sans text-[15px] font-semibold">{doc.title}</h3>
        </div>
        <span className="text-xs text-muted-foreground">{new Date(doc.issuedAt).toLocaleDateString("pt-BR")}</span>
      </div>
      <dl className="mt-3 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
        <div>
          <dt className="font-semibold uppercase tracking-wide">Emitido em</dt>
          <dd className="mt-0.5 text-foreground">{new Date(doc.issuedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</dd>
        </div>
        <div>
          <dt className="font-semibold uppercase tracking-wide">Emissor</dt>
          <dd className="mt-0.5 text-foreground">
            {doc.issuerName || "Equipe clínica"}
            {doc.specialty ? ` · ${SPECIALTY_LABELS[doc.specialty] ?? doc.specialty}` : ""}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="font-semibold uppercase tracking-wide">Código de verificação</dt>
          <dd className="mt-0.5 text-foreground">
            <code>{doc.verificationCode}</code>
          </dd>
        </div>
      </dl>
      <div className="mt-3">
        <Button size="sm" variant="outline" onClick={() => void printDocument()}>
          <PrinterIcon aria-hidden />
          Imprimir / Salvar PDF
        </Button>
      </div>
      {printArea}
    </article>
  );
}

function ReportCard({ report, patientName }: { report: PatientReport; patientName: string }) {
  const { print, printArea } = usePrintableDocument();
  return (
    <article className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-sans text-[15px] font-semibold">{report.title}</h3>
        <span className="text-xs text-muted-foreground">{report.publishedAt ? formatListTime(report.publishedAt) : ""}</span>
      </div>
      <p className="mt-2 text-sm whitespace-pre-line">{report.summary}</p>
      {report.focus90Days ? (
        <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm">
          <strong>Foco dos próximos 90 dias:</strong> {report.focus90Days}
        </p>
      ) : null}
      <div className="mt-3">
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            print({
              kind: "report",
              patientName,
              title: report.title,
              summary: report.summary,
              focus90Days: report.focus90Days,
              publishedAt: report.publishedAt,
              professionalName: null,
            })
          }
        >
          <PrinterIcon aria-hidden />
          Imprimir / Salvar PDF
        </Button>
      </div>
      {printArea}
    </article>
  );
}

function PatientPortalContent() {
  const me = useCurrentUser();
  const reports = useQuery({ queryKey: [...KEY, "reports"], queryFn: ({ signal }) => unwrap(api.GET("/v1/patient/reports", { signal })) });
  const documents = useQuery({ queryKey: [...KEY, "documents"], queryFn: ({ signal }) => unwrap(api.GET("/v1/patient/documents", { signal })) });
  const prescriptions = useQuery({ queryKey: [...KEY, "prescriptions"], queryFn: ({ signal }) => unwrap(api.GET("/v1/patient/prescriptions", { signal })) });
  const measurements = useQuery({ queryKey: [...KEY, "measurements"], queryFn: ({ signal }) => unwrap(api.GET("/v1/patient/measurements", { signal })) });
  const appointments = useQuery({ queryKey: [...KEY, "appointments"], queryFn: ({ signal }) => unwrap(api.GET("/v1/patient/appointments", { signal })) });

  return (
    <div className="space-y-6">
      <PageHeader title="Meu portal" description="Seus relatórios, receitas, exames, evolução e acompanhamento." />

      <section aria-labelledby="reports-heading" className="space-y-3">
        <h2 id="reports-heading" className="font-sans text-lg font-semibold">Relatórios publicados</h2>
        {reports.isPending ? <LoadingState rows={2} /> : reports.isError ? <ErrorState description={describeApiError(reports.error)} onRetry={() => void reports.refetch()} /> : reports.data.items.length === 0 ? (
          <EmptyState title="Nenhum relatório publicado" description="Quando seu médico publicar um relatório, ele aparece aqui." />
        ) : (
          reports.data.items.map((r) => <ReportCard key={r.id} report={r} patientName={me.name} />)
        )}
      </section>

      <section aria-labelledby="documents-heading" className="space-y-3">
        <h2 id="documents-heading" className="font-sans text-lg font-semibold">Meus documentos</h2>
        {documents.isPending ? (
          <LoadingState rows={2} />
        ) : documents.isError ? (
          <ErrorState description={describeApiError(documents.error)} onRetry={() => void documents.refetch()} />
        ) : documents.data.items.length === 0 ? (
          <EmptyState
            icon={FileTextIcon}
            title="Nenhum documento emitido ainda"
            description="Atestados, declarações de comparecimento, encaminhamentos, laudos e pedidos de exames emitidos pelo seu médico aparecem aqui."
            className={card}
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {documents.data.items.map((doc) => (
              <PatientDocumentCard key={doc.id} document={doc} patientName={me.name} />
            ))}
          </div>
        )}
      </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section aria-labelledby="rx-heading" className={card}>
            <h2 id="rx-heading" className="font-sans text-[15px] font-semibold">Minhas receitas</h2>
            {prescriptions.isPending ? <LoadingState rows={2} /> : prescriptions.isError ? <ErrorState description={describeApiError(prescriptions.error)} onRetry={() => void prescriptions.refetch()} /> : prescriptions.data.items.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Nenhuma receita assinada.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {prescriptions.data.items.map((rx) => (
                  <li key={rx.id} className="rounded-xl border p-3 text-sm">
                    <p className="font-medium">{KIND_LABELS[rx.kind] ?? rx.kind} · {rx.signedAt ? new Date(rx.signedAt).toLocaleDateString("pt-BR") : ""}</p>
                    <ul className="mt-1.5 space-y-1">
                      {rx.items.map((item, i) => (
                        <li key={i}><span className="font-medium">{item.name}</span>{item.dose ? ` — ${item.dose}` : ""}{item.frequency ? ` · ${item.frequency}` : ""}{item.route ? ` · ${item.route}` : ""}</li>
                      ))}
                    </ul>
                    <p className="mt-2 text-xs text-muted-foreground">Código de verificação: <code>{rx.verificationCode}</code></p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="appointments-heading" className={card}>
            <h2 id="appointments-heading" className="font-sans text-[15px] font-semibold">Consultas</h2>
            {appointments.isPending ? <LoadingState rows={2} /> : appointments.isError ? <ErrorState description={describeApiError(appointments.error)} onRetry={() => void appointments.refetch()} /> : appointments.data.items.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">Nenhuma consulta agendada.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {appointments.data.items.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm">
                    <span>{TYPE_LABELS[a.type] ?? a.type} · {new Date(a.scheduledAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}{a.doctorName ? ` · ${a.doctorName}` : ""}</span>
                    <span className={pill}>{STATUS_LABELS[a.status] ?? a.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <section aria-labelledby="evolution-heading" className={card}>
          <h2 id="evolution-heading" className="font-sans text-[15px] font-semibold">Minha evolução</h2>
          {measurements.isPending ? <LoadingState rows={2} /> : measurements.isError ? <ErrorState description={describeApiError(measurements.error)} onRetry={() => void measurements.refetch()} /> : measurements.data.items.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Sua série de composição corporal aparece aqui após a primeira avaliação.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground"><tr><th className="py-1.5">Data</th><th className="py-1.5">Peso</th><th className="py-1.5">Gordura</th><th className="py-1.5">Massa magra</th><th className="py-1.5">Músculo esquelético</th><th className="py-1.5">TMB</th></tr></thead>
                <tbody>
                  {measurements.data.items.map((m) => (
                    <tr key={m.id} className="border-t">
                      <td className="py-2">{new Date(m.measuredAt).toLocaleDateString("pt-BR")}</td>
                      <td className="py-2">{m.weightKg != null ? `${m.weightKg} kg` : "—"}</td>
                      <td className="py-2">{m.bodyFatPct != null ? `${m.bodyFatPct}%` : "—"}</td>
                      <td className="py-2">{m.leanMassKg != null ? `${m.leanMassKg} kg` : "—"}</td>
                      <td className="py-2">{m.skeletalMuscleKg != null ? `${m.skeletalMuscleKg} kg` : "—"}</td>
                      <td className="py-2">{m.bmrKcal != null ? `${m.bmrKcal} kcal` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <CheckInCard />
          <CareChatCard />
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <ExamsCard />
          <ConsentsCard />
        </div>
    </div>
  );
}

export function PatientPortalPage() {
  return (
    <PageGuard>
      <PatientPortalContent />
    </PageGuard>
  );
}
