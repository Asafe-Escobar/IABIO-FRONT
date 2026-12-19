"use client";

import { ArrowLeftIcon, BotIcon, HeadsetIcon, Loader2Icon, MessageSquareOffIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState } from "@/components/states/states";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, describeApiError } from "@/lib/api";
import type { Contact, Conversation } from "@/lib/api/types";
import { useCurrentUser } from "@/lib/auth/auth-provider";
import { useAcceptHandoff, usePendingHandoffFor } from "@/features/handoffs/hooks";
import { LeadPanel } from "@/features/leads/lead-panel";
import { Copilot } from "@/features/handoffs/copilot";
import { OriginBanner } from "@/features/leads/origin-banner";
import { isOwnedByAnotherAttendant } from "@/lib/domain/opportunity";

import { actionErrorMessage } from "../errors";
import { contactDisplayName, formatMessageTime, formatPhone } from "../format";
import { useContact, useConversation, useOpenOpportunity, useSetConversationStatus } from "../hooks";
import type { ConversationStatus } from "../types";
import { AiSummary } from "./ai-summary";
import { Composer } from "./composer";
import { MessageList } from "./message-list";
import { StatusBadge } from "./status-badge";

const STATUS_SUCCESS: Record<ConversationStatus, string> = {
  human: "Você assumiu a conversa. A IA ficou em silêncio.",
  ai: "Conversa devolvida para a IA.",
  closed: "Conversa encerrada.",
};

function BackLink() {
  return (
    <Button asChild variant="ghost" size="icon" className="lg:hidden">
      <Link href="/inbox" aria-label="Voltar para a lista de conversas">
        <ArrowLeftIcon aria-hidden />
      </Link>
    </Button>
  );
}

const OWNED_BY_OTHER = "Este lead está com outro atendente. Só ele, um gestor ou um administrador pode responder.";

function ThreadActions({ conversation, ownedByOther }: { conversation: Conversation; ownedByOther: boolean }) {
  const setStatus = useSetConversationStatus(conversation.id);
  const currentUser = useCurrentUser();
  const pending = usePendingHandoffFor(conversation.id);
  // Round-robin may assign the handoff to someone else: only they can accept it (API 403).
  const handoff = pending && (!pending.assignedUserId || pending.assignedUserId === currentUser.id) ? pending : undefined;
  const accept = useAcceptHandoff();
  const pendingStatus = setStatus.isPending ? setStatus.variables : undefined;

  const change = (status: ConversationStatus) =>
    setStatus.mutate(status, {
      onSuccess: () => toast.success(STATUS_SUCCESS[status]),
      onError: (error) => toast.error("Não foi possível atualizar a conversa", { description: actionErrorMessage(error) }),
    });

  if (ownedByOther) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {handoff ? (
        <Button
          size="sm"
          disabled={accept.isPending}
          onClick={() =>
            accept.mutate(handoff.id, {
              onSuccess: () => toast.success("Lead aceito. A conversa agora é sua."),
              onError: (error) => toast.error("Não foi possível aceitar o lead", { description: actionErrorMessage(error) }),
            })
          }
        >
          {accept.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : <HeadsetIcon aria-hidden />}
          Aceitar lead
        </Button>
      ) : conversation.status === "ai" ? (
        <Button size="sm" onClick={() => change("human")} disabled={setStatus.isPending}>
          {pendingStatus === "human" ? <Loader2Icon className="animate-spin" aria-hidden /> : <HeadsetIcon aria-hidden />}
          Assumir conversa
        </Button>
      ) : null}
      {conversation.status === "human" ? (
        <Button size="sm" variant="outline" onClick={() => change("ai")} disabled={setStatus.isPending}>
          {pendingStatus === "ai" ? <Loader2Icon className="animate-spin" aria-hidden /> : <BotIcon aria-hidden />}
          Devolver para a IA
        </Button>
      ) : null}
      {conversation.status !== "closed" ? (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button size="sm" variant="ghost" disabled={setStatus.isPending}>
              Encerrar
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Encerrar esta conversa?</AlertDialogTitle>
              <AlertDialogDescription>
                A conversa sai da fila de atendimento. Se o lead escrever de novo, uma nova conversa é aberta.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={() => change("closed")}>Encerrar conversa</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </div>
  );
}

function blockedReason(conversation: Conversation, contact: Contact | undefined, ownedByOther: boolean): string | null {
  if (conversation.status === "closed") return "Conversa encerrada. Não é possível enviar mensagens.";
  if (ownedByOther) return OWNED_BY_OTHER;
  if (contact?.optedOut) return "Este contato pediu para não receber mensagens (opt-out). O envio está bloqueado.";
  if (!conversation.instanceId) return "Esta conversa não tem um número de WhatsApp vinculado.";
  if (conversation.status === "ai") return "A IA está conduzindo. Assuma a conversa para responder.";
  return null;
}

export function ConversationView({ conversationId }: { conversationId: string }) {
  const user = useCurrentUser();
  const [draft, setDraft] = useState("");
  const pendingHandoff = usePendingHandoffFor(conversationId);
  const conversation = useConversation(conversationId);
  const contact = useContact(conversation.data?.contactId);
  const opportunity = useOpenOpportunity(conversation.data?.contactId);

  useEffect(() => {
    if (contact.data) document.title = `${contactDisplayName(contact.data)} · Inbox · Atende.ai`;
  }, [contact.data]);

  if (conversation.isPending) {
    return (
      <div role="status" aria-live="polite" className="flex h-full flex-col">
        <span className="sr-only">Carregando conversa…</span>
        <div className="flex items-center gap-3 border-b p-3">
          <Skeleton className="size-10 rounded-full" />
          <Skeleton className="h-5 w-48" />
        </div>
        <div className="flex-1 bg-muted/40" />
      </div>
    );
  }

  if (conversation.isError) {
    const notFound = conversation.error instanceof ApiError && conversation.error.code === "NOT_FOUND";
    return (
      <div className="flex h-full flex-col">
        <div className="border-b p-2">
          <BackLink />
        </div>
        <div className="p-4">
          {notFound ? (
            <EmptyState
              icon={MessageSquareOffIcon}
              title="Conversa não encontrada"
              description="Ela pode ter sido excluída a pedido do titular."
            />
          ) : (
            <ErrorState description={describeApiError(conversation.error)} onRetry={() => void conversation.refetch()} />
          )}
        </div>
      </div>
    );
  }

  const data = conversation.data;
  const name = contact.data ? contactDisplayName(contact.data) : null;
  const ownedByOther = isOwnedByAnotherAttendant(opportunity.data ?? undefined, user);

  return (
    <div className="flex h-full min-h-0">
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-card px-2 py-3 sm:px-5">
        <BackLink />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-sans text-lg font-semibold">
            {name ?? (contact.isError ? "Contato indisponível" : <Skeleton className="h-5 w-40" />)}
          </h2>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>
              {contact.data?.name ? `${formatPhone(contact.data.phoneE164)} · ` : ""}desde {formatMessageTime(data.createdAt)}
            </span>
            <StatusBadge status={data.status} dot />
            {contact.data?.optedOut ? <span className="font-medium text-destructive">Opt-out</span> : null}
          </p>
        </div>
        <ThreadActions conversation={data} ownedByOther={ownedByOther} />
      </header>
      <AiSummary conversation={data} />
      <OriginBanner opportunityId={opportunity.data?.id} />
      <MessageList conversationId={data.id} currentUserId={user.id} />
      <Composer
        conversationId={data.id}
        blockedReason={blockedReason(data, contact.data, ownedByOther)}
        text={draft}
        onTextChange={setDraft}
      />
    </div>
    <div className="hidden w-[340px] shrink-0 border-l xl:block">
      <LeadPanel
        opportunityId={opportunity.data?.id}
        summary={data.summary}
        copilot={
          <Copilot
            conversation={data}
            waitingHuman={Boolean(pendingHandoff)}
            canAct={!ownedByOther}
            onUseSuggestion={setDraft}
          />
        }
      />
    </div>
    </div>
  );
}
