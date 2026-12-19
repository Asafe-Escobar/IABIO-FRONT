"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeftIcon, MessageSquareIcon } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";

import { PageGuard } from "@/components/layout/page-guard";
import { ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { api, describeApiError, unwrap } from "@/lib/api";
import type { OpportunityDetail } from "@/lib/api/types";
import {
  SOURCE_DETAIL,
  SOURCE_LABELS,
  STAGE_LABELS,
  STAGE_ORDER,
  scoreTone,
  type Stage,
} from "@/lib/domain/opportunity";
import { contactDisplayName, formatFullDateTime, formatPhone } from "@/features/inbox/format";
import { cn } from "@/lib/utils";

import { useHandoffThreshold } from "@/features/agent/hooks";

import { useOpportunityDetail } from "./hooks";
import { FIELD_LABELS, Row } from "./lead-panel";
import { useStageChange } from "./stage-change";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-card p-5">
      <h2 className="font-sans text-[15px] font-semibold">{title}</h2>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function ConversationLink({ contactId }: { contactId: string }) {
  const conversation = useQuery({
    queryKey: ["inbox", "conversations", "of-contact", contactId],
    queryFn: ({ signal }) =>
      unwrap(api.GET("/v1/conversations", { params: { query: { contactId, limit: 1 } }, signal })),
    select: (page) => page.items[0],
  }).data;
  if (!conversation) return null;
  return (
    <Button asChild>
      <Link href={`/inbox/${conversation.id}`}>
        <MessageSquareIcon aria-hidden />
        Abrir conversa
      </Link>
    </Button>
  );
}

function Record({ data }: { data: OpportunityDetail }) {
  const { changeStage, dialog, isPending } = useStageChange();
  const threshold = useHandoffThreshold();
  const { contact, attribution } = data;
  const yesNo = (value: boolean) => (value ? "Sim" : "Não");

  return (
    <div className="space-y-6">
      <Link href="/leads" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" aria-hidden />
        Leads
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[28px] font-semibold">{contactDisplayName(contact)}</h1>
          <p className="text-sm text-muted-foreground">
            {formatPhone(contact.phoneE164)} · lead desde {formatFullDateTime(data.createdAt)}
          </p>
        </div>
        <ConversationLink contactId={contact.id} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Section title="Oportunidade">
          <dl>
            <Row
              label="Score"
              value={<span className={cn("rounded-md px-1.5 font-semibold", scoreTone(data.score))}>{data.score}/100</span>}
            />
            <Row label="Limite para transferir" value={threshold} />
            <Row label="Dono" value={data.ownerType === "ai" ? "IA" : "Equipe"} />
            <Row
              label="Valor estimado"
              value={
                data.estimatedValue !== null
                  ? data.estimatedValue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
                  : "—"
              }
            />
            {data.lostReason ? <Row label="Motivo" value={data.lostReason} /> : null}
          </dl>
          <label htmlFor="record-stage" className="mt-3 block text-[13px] font-semibold text-muted-foreground">
            Etapa
          </label>
          <select
            id="record-stage"
            value={data.stage}
            disabled={isPending}
            onChange={(event) => changeStage(data.id, event.target.value as Stage)}
            className="mt-1.5 h-9 w-full rounded-md border bg-card px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {STAGE_ORDER.map((stage) => (
              <option key={stage} value={stage}>
                {STAGE_LABELS[stage]}
              </option>
            ))}
          </select>
          {dialog}
        </Section>

        <Section title="Contato">
          <dl>
            <Row label="Telefone" value={formatPhone(contact.phoneE164)} />
            <Row label="E-mail" value={contact.email ?? "—"} />
            <Row label="Cidade" value={contact.city ?? "—"} />
            <Row label="Etiquetas" value={contact.tags.length ? contact.tags.join(", ") : "—"} />
            <Row label="Consentimento" value={yesNo(contact.consentContact)} />
            <Row
              label="Opt-out"
              value={contact.optedOut ? `Sim${contact.optedOutAt ? ` · ${formatFullDateTime(contact.optedOutAt)}` : ""}` : "Não"}
              tone={contact.optedOut ? "text-right font-medium text-destructive" : undefined}
            />
          </dl>
        </Section>

        <Section title="Qualificação">
          {data.qualifications.length ? (
            <dl>
              {data.qualifications.map((item) => (
                <Row key={item.id} label={FIELD_LABELS[item.field] ?? item.field} value={item.value} />
              ))}
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">Nenhum critério coletado ainda.</p>
          )}
        </Section>

        <Section title="Origem (anúncio)">
          {attribution ? (
            <dl>
              <Row label="Plataforma" value={`${SOURCE_LABELS[attribution.source]}${SOURCE_DETAIL[attribution.source] ? ` · ${SOURCE_DETAIL[attribution.source]}` : ""}`} />
              <Row label="Campanha" value={attribution.utmCampaign ?? attribution.campaignId ?? "—"} />
              <Row label="Anúncio" value={attribution.headline ?? attribution.adId ?? "—"} />
              {attribution.keyword ? <Row label="Palavra-chave" value={attribution.keyword} /> : null}
              {attribution.sourceUrl ? <Row label="Página" value={attribution.sourceUrl} /> : null}
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">Sem atribuição registrada.</p>
          )}
        </Section>

        <Section title="Histórico">
          <ol className="space-y-2 text-sm">
            {data.touches.map((touch) => (
              <li key={touch.id} className="flex justify-between gap-3">
                <span>Contato via {SOURCE_LABELS[touch.source]}</span>
                <time dateTime={touch.createdAt} className="text-muted-foreground">
                  {formatFullDateTime(touch.createdAt)}
                </time>
              </li>
            ))}
            <li className="flex justify-between gap-3">
              <span>Etapa atual: {STAGE_LABELS[data.stage]}</span>
              <time dateTime={data.stageChangedAt} className="text-muted-foreground">
                {formatFullDateTime(data.stageChangedAt)}
              </time>
            </li>
            <li className="flex justify-between gap-3">
              <span>Oportunidade criada</span>
              <time dateTime={data.createdAt} className="text-muted-foreground">
                {formatFullDateTime(data.createdAt)}
              </time>
            </li>
          </ol>
        </Section>
      </div>
    </div>
  );
}

function RecordLoader({ id }: { id: string }) {
  const detail = useOpportunityDetail(id);
  if (detail.isPending) return <LoadingState rows={8} />;
  if (detail.isError) return <ErrorState description={describeApiError(detail.error)} onRetry={() => void detail.refetch()} />;
  return <Record data={detail.data} />;
}

export function LeadRecordRoute() {
  const { opportunityId } = useParams<{ opportunityId: string }>();
  return (
    <PageGuard>
      <RecordLoader key={opportunityId} id={opportunityId} />
    </PageGuard>
  );
}
