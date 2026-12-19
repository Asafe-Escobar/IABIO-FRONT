"use client";

import { ArrowLeftIcon, BotIcon, HeadsetIcon, Loader2Icon, MessageSquareOffIcon } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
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
import type { Contact, Conversation, Opportunity } from "@/lib/api/types";
import { useCurrentUser } from "@/lib/auth/auth-provider";
import { STAGE_LABELS, isOwnedByAnotherAttendant } from "@/lib/domain/opportunity";

import { actionErrorMessage } from "../errors";
import { contactDisplayName, formatPhone } from "../format";
import { useContact, useConversation, useOpenOpportunity, useSetConversationStatus } from "../hooks";
import type { ConversationStatus } from "../types";
import { AiSummary } from "./ai-summary";
import { Composer } from "./composer";
import { ContactAvatar } from "./contact-avatar";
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
  const pendingStatus = setStatus.isPending ? setStatus.variables : undefined;

  const change = (status: ConversationStatus) =>
    setStatus.mutate(status, {
      onSuccess: () => toast.success(STATUS_SUCCESS[status]),
      onError: (error) => toast.error("Não foi possível atualizar a conversa", { description: actionErrorMessage(error) }),
    });

  if (ownedByOther) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {conversation.status === "ai" ? (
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

function blockedReason(
  conversation: Conversation,
  contact: Contact | undefined,
  ownedByOther: boolean,
  takeOver: React.ReactNode,
): React.ReactNode | null {
  if (conversation.status === "closed") return "Conversa encerrada. Não é possível enviar mensagens.";
  if (ownedByOther) return OWNED_BY_OTHER;
  if (contact?.optedOut) return "Este contato pediu para não receber mensagens (opt-out). O envio está bloqueado.";
  if (!conversation.instanceId) return "Esta conversa não tem um número de WhatsApp vinculado.";
  if (conversation.status === "ai") {
    return (
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span>A IA está conduzindo esta conversa. Assuma para responder ao lead.</span>
        {takeOver}
      </span>
    );
  }
  return null;
}

function TakeOverButton({ conversationId }: { conversationId: string }) {
  const setStatus = useSetConversationStatus(conversationId);
  return (
    <Button
      size="sm"
      disabled={setStatus.isPending}
      onClick={() =>
        setStatus.mutate("human", {
          onSuccess: () => toast.success(STATUS_SUCCESS.human),
          onError: (error) =>
            toast.error("Não foi possível assumir a conversa", { description: actionErrorMessage(error) }),
        })
      }
    >
      Assumir e responder
    </Button>
  );
}

function OpportunityChip({ opportunity }: { opportunity: Opportunity }) {
  return (
    <span className="rounded-full border px-2 py-0.5">
      {STAGE_LABELS[opportunity.stage]} · Score {opportunity.score}
    </span>
  );
}

export function ConversationView({ conversationId }: { conversationId: string }) {
  const user = useCurrentUser();
  const conversation = useConversation(conversationId);
  const contact = useContact(conversation.data?.contactId);
  const opportunity = useOpenOpportunity(conversation.data?.contactId);

  useEffect(() => {
    if (contact.data) document.title = `${contactDisplayName(contact.data)} · Inbox · IABIO`;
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
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-2 py-2 sm:px-4">
        <BackLink />
        <ContactAvatar contact={contact.data} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold">
            {name ?? (contact.isError ? "Contato indisponível" : <Skeleton className="h-5 w-40" />)}
          </h2>
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {contact.data?.name ? <span>{formatPhone(contact.data.phoneE164)}</span> : null}
            <StatusBadge status={data.status} />
            {opportunity.data ? <OpportunityChip opportunity={opportunity.data} /> : null}
            {contact.data?.optedOut ? <span className="font-medium text-destructive">Opt-out</span> : null}
          </p>
        </div>
        <ThreadActions conversation={data} ownedByOther={ownedByOther} />
      </header>
      <AiSummary conversation={data} />
      <MessageList conversationId={data.id} currentUserId={user.id} />
      <Composer
        conversationId={data.id}
        blockedReason={blockedReason(data, contact.data, ownedByOther, <TakeOverButton conversationId={data.id} />)}
      />
    </div>
  );
}
