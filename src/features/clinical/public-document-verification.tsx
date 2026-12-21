"use client";

import { useQuery } from "@tanstack/react-query";
import { BadgeCheckIcon, ShieldAlertIcon } from "lucide-react";
import { useParams } from "next/navigation";

import { ErrorState, LoadingState } from "@/components/states/states";
import { CLINIC_NAME } from "@/features/clinical/printable-document";
import { DOCUMENT_KIND_LABELS, DOCUMENT_STATUS_LABELS, SPECIALTY_LABELS } from "@/features/clinical/clinical-labels";
import { api, ApiError, describeApiError, unwrap } from "@/lib/api";
import { cn } from "@/lib/utils";

/** Reads the code from the URL (inside <Suspense>, as Next 16 requires for URL data during prerender). */
export function PublicDocumentVerificationRoute() {
  const params = useParams<{ code?: string | string[] }>();
  const raw = Array.isArray(params.code) ? params.code[0] : params.code;
  const code = raw ? decodeURIComponent(raw) : "";
  return <PublicDocumentVerification key={code} code={code} />;
}

/**
 * Public page (no login) reached from the QR code of a clinical document. Uses only the minimal
 * verification contract: kind, status, issue date, issuer, specialty (optional) and the masked
 * patient name. The clinical content (title/body) is never returned by the API nor shown here.
 */
export function PublicDocumentVerification({ code }: { code: string }) {
  const document = useQuery({
    queryKey: ["public-clinical-document", code],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/public/clinical-documents/{code}", { params: { path: { code } }, signal })),
  });

  const notFound = document.error instanceof ApiError && document.error.status === 404;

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
            title={notFound ? "Documento não encontrado" : "Não foi possível verificar o documento"}
            description={
              notFound
                ? "Não encontramos nenhum documento clínico com este código de verificação. Confira o código impresso no documento."
                : describeApiError(document.error)
            }
            onRetry={notFound ? undefined : () => void document.refetch()}
            className="rounded-2xl bg-card"
          />
        ) : (
          <article className="space-y-5 rounded-2xl border bg-card p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    "flex size-11 shrink-0 items-center justify-center rounded-xl",
                    document.data.status === "cancelled" ? "bg-destructive/10 text-destructive" : "bg-emerald-500/10 text-emerald-700",
                  )}
                  aria-hidden
                >
                  {document.data.status === "cancelled" ? <ShieldAlertIcon className="size-5" /> : <BadgeCheckIcon className="size-5" />}
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Resultado da verificação</p>
                  <h2 className="mt-0.5 font-heading text-xl font-semibold">
                    {document.data.status === "cancelled" ? "Documento cancelado" : "Documento válido"}
                  </h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">Emitido pelo sistema com código de verificação.</p>
                </div>
              </div>
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
                  document.data.status === "cancelled" ? "bg-destructive/10 text-destructive" : "bg-emerald-500/10 text-emerald-700",
                )}
              >
                {document.data.status === "cancelled" ? <ShieldAlertIcon className="size-3.5" aria-hidden /> : <BadgeCheckIcon className="size-3.5" aria-hidden />}
                {document.data.status === "cancelled" ? "Documento cancelado" : "Documento válido"}
              </span>
            </div>

            <dl className="grid gap-3 rounded-xl bg-muted/40 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Tipo de documento</dt>
                <dd className="mt-0.5 font-medium">{DOCUMENT_KIND_LABELS[document.data.kind] ?? document.data.kind}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Status</dt>
                <dd className={cn("mt-0.5 font-medium", document.data.status === "cancelled" && "text-destructive")}>
                  {DOCUMENT_STATUS_LABELS[document.data.status] ?? document.data.status}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Data de emissão</dt>
                <dd className="mt-0.5">{new Date(document.data.issuedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Paciente</dt>
                <dd className="mt-0.5">{document.data.patientName ?? "Não informado"}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Emitido por</dt>
                <dd className="mt-0.5">{document.data.issuerName || "Equipe clínica"}</dd>
              </div>
              {document.data.specialty ? (
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Especialidade</dt>
                  <dd className="mt-0.5">{SPECIALTY_LABELS[document.data.specialty] ?? document.data.specialty}</dd>
                </div>
              ) : null}
              <div className="sm:col-span-2">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Código verificado</dt>
                <dd className="mt-0.5 font-mono text-xs break-all">{code}</dd>
              </div>
            </dl>

            <p className="rounded-xl border border-dashed bg-muted/20 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
              Por segurança, esta página exibe apenas os dados de verificação do documento (tipo, status, data, emissor e paciente mascarado). O conteúdo clínico completo não é
              divulgado publicamente; em caso de dúvida, solicite o documento impresso ao paciente ou à clínica.
            </p>
          </article>
        )}

        <p className="text-center text-xs text-muted-foreground">Documento gerado pelo sistema · {CLINIC_NAME}. Confira sempre o código de verificação impresso no documento.</p>
      </div>
    </main>
  );
}
