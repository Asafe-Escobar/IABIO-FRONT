"use client";

import { useQuery } from "@tanstack/react-query";
import { BadgeCheckIcon, ShieldAlertIcon } from "lucide-react";
import { useParams } from "next/navigation";

import { ErrorState, LoadingState } from "@/components/states/states";
import { CLINIC_NAME } from "@/features/clinical/printable-document";
import { bodyEntries, DOCUMENT_STATUS_LABELS, SPECIALTY_LABELS } from "@/features/clinical/clinical-labels";
import { api, describeApiError, unwrap } from "@/lib/api";
import { cn } from "@/lib/utils";

/** Reads the code from the URL (inside <Suspense>, as Next 16 requires for URL data during prerender). */
export function PublicDocumentVerificationRoute() {
  const params = useParams<{ code?: string | string[] }>();
  const raw = Array.isArray(params.code) ? params.code[0] : params.code;
  const code = raw ? decodeURIComponent(raw) : "";
  return <PublicDocumentVerification key={code} code={code} />;
}

/** Public page (no login) reached from the QR code of a clinical document. */
export function PublicDocumentVerification({ code }: { code: string }) {
  const document = useQuery({
    queryKey: ["public-clinical-document", code],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/public/clinical-documents/{code}", { params: { path: { code } }, signal })),
  });

  return (
    <main className="min-h-dvh bg-background px-4 py-10">
      <div className="mx-auto max-w-2xl space-y-5">
        <header className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl bg-neutral-900 text-base font-bold text-white">MC</span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">Verificação pública de documento</p>
            <h1 className="font-heading text-2xl font-semibold">{CLINIC_NAME}</h1>
          </div>
        </header>

        {document.isPending ? (
          <LoadingState rows={3} />
        ) : document.isError ? (
          <ErrorState
            title="Documento não encontrado"
            description={describeApiError(document.error)}
            onRetry={() => void document.refetch()}
            className="rounded-2xl bg-card"
          />
        ) : (
          <article className="space-y-4 rounded-2xl border bg-card p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{document.data.patientName ?? "Paciente"}</p>
                <h2 className="mt-0.5 font-heading text-xl font-semibold">{document.data.title}</h2>
              </div>
              {document.data.status === "cancelled" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-semibold text-destructive">
                  <ShieldAlertIcon className="size-3.5" aria-hidden />
                  Documento cancelado
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                  <BadgeCheckIcon className="size-3.5" aria-hidden />
                  Documento válido
                </span>
              )}
            </div>

            <dl className="grid gap-3 rounded-xl bg-muted/40 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Emitido em</dt>
                <dd className="mt-0.5">{new Date(document.data.issuedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Profissional emissor</dt>
                <dd className="mt-0.5">
                  {document.data.issuerName || "Equipe clínica"} · {SPECIALTY_LABELS[document.data.specialty] ?? document.data.specialty}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Status</dt>
                <dd className={cn("mt-0.5", document.data.status === "cancelled" && "text-destructive")}>{DOCUMENT_STATUS_LABELS[document.data.status] ?? document.data.status}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Código informado</dt>
                <dd className="mt-0.5 font-mono text-xs break-all">{code}</dd>
              </div>
            </dl>

            <section className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Conteúdo do documento</h3>
              {bodyEntries(document.data.body).length ? (
                bodyEntries(document.data.body).map((entry) => (
                  <div key={entry.key} className="rounded-xl border px-4 py-3 text-sm">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{entry.label}</p>
                    <p className="mt-1 whitespace-pre-line">{entry.value}</p>
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">Sem conteúdo adicional.</p>
              )}
            </section>
          </article>
        )}

        <p className="text-center text-xs text-muted-foreground">Documento gerado pelo sistema · {CLINIC_NAME}. Confira sempre o código de verificação impresso no documento.</p>
      </div>
    </main>
  );
}
