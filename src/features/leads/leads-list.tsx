"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { UsersRoundIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { PageGuard } from "@/components/layout/page-guard";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { api, describeApiError, unwrap } from "@/lib/api";
import { SOURCE_LABELS, STAGE_DOT, STAGE_LABELS, STAGE_ORDER, scoreTone, type Stage } from "@/lib/domain/opportunity";
import { contactDisplayName, formatListTime, formatPhone } from "@/features/inbox/format";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 50;

function LeadsTable() {
  const [stage, setStage] = useState<Stage | "all">("all");
  const [page, setPage] = useState(0);
  const query = useQuery({
    queryKey: ["opportunities", "list", stage, page],
    queryFn: ({ signal }) =>
      unwrap(
        api.GET("/v1/opportunities", {
          params: { query: { limit: PAGE_SIZE, offset: page * PAGE_SIZE, ...(stage === "all" ? {} : { stage }) } },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
  });
  const pages = query.data ? Math.max(1, Math.ceil(query.data.total / PAGE_SIZE)) : 1;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Leads"
        description="Oportunidades de todos os canais, com etapa, score e origem."
        actions={
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            Etapa
            <select
              value={stage}
              onChange={(event) => {
                setStage(event.target.value as Stage | "all");
                setPage(0);
              }}
              className="h-9 rounded-md border bg-card px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="all">Todas</option>
              {STAGE_ORDER.map((value) => (
                <option key={value} value={value}>
                  {STAGE_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
        }
      />
      {query.isPending ? (
        <LoadingState rows={6} />
      ) : query.isError ? (
        <ErrorState description={describeApiError(query.error)} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState icon={UsersRoundIcon} title="Nenhum lead" description="Os leads aparecem aqui quando chegam pelo WhatsApp ou pelos anúncios." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Lead</th>
                <th scope="col" className="px-4 py-3 font-medium">Etapa</th>
                <th scope="col" className="px-4 py-3 font-medium">Score</th>
                <th scope="col" className="px-4 py-3 font-medium">Origem</th>
                <th scope="col" className="px-4 py-3 font-medium">Dono</th>
                <th scope="col" className="px-4 py-3 font-medium">Atualizado</th>
              </tr>
            </thead>
            <tbody>
              {query.data.items.map((item) => (
                <tr key={item.id} className="border-b last:border-b-0 hover:bg-muted/50">
                  <td className="px-4 py-3">
                    <Link href={`/leads/${item.id}`} className="font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {contactDisplayName(item.contact)}
                    </Link>
                    {item.contact.name ? <p className="text-xs text-muted-foreground">{formatPhone(item.contact.phoneE164)}</p> : null}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-2">
                      <span className={cn("size-2 rounded-full", STAGE_DOT[item.stage])} aria-hidden />
                      {STAGE_LABELS[item.stage]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn("rounded-md px-1.5 font-semibold", scoreTone(item.score))}>{item.score}</span>
                  </td>
                  <td className="px-4 py-3">
                    {item.attribution ? SOURCE_LABELS[item.attribution.source] : "—"}
                    {item.attribution?.campaign ? <p className="text-xs text-muted-foreground">{item.attribution.campaign}</p> : null}
                  </td>
                  <td className="px-4 py-3">{item.ownerType === "ai" ? "IA" : (item.owner?.name ?? "Equipe")}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatListTime(item.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 ? (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
            Anterior
          </Button>
          <span className="text-muted-foreground">
            Página {page + 1} de {pages}
          </span>
          <Button variant="outline" size="sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>
            Próxima
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function LeadsList() {
  return (
    <PageGuard>
      <LeadsTable />
    </PageGuard>
  );
}
