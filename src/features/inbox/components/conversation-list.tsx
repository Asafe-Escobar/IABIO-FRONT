"use client";

import { MessagesSquareIcon } from "lucide-react";

import { EmptyState, ErrorState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { describeApiError } from "@/lib/api";

import { sortConversations } from "../cache";
import { useConversationList } from "../hooks";
import type { ConversationFilter } from "../types";
import { ConversationListItem } from "./conversation-list-item";

const EMPTY_TEXT: Record<ConversationFilter, string> = {
  all: "Quando um lead mandar mensagem no WhatsApp, a conversa aparece aqui.",
  ai: "Nenhuma conversa sendo atendida pela IA agora.",
  waiting: "Nenhum lead aguardando um atendente.",
  mine: "Nenhuma conversa com você agora.",
};

function ListSkeleton() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Carregando conversas…</span>
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="flex gap-3 border-b px-5 py-4">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ConversationList({ selectedId, filter, q }: { selectedId?: string; filter: ConversationFilter; q: string }) {
  const query = useConversationList(filter, q);
  const conversations = sortConversations(query.data);

  if (query.isPending) return <ListSkeleton />;
  if (query.isError) {
    return (
      <div className="p-3">
        <ErrorState description={describeApiError(query.error)} onRetry={() => void query.refetch()} />
      </div>
    );
  }
  if (conversations.length === 0) {
    return (
      <div className="p-3">
        <EmptyState
          icon={MessagesSquareIcon}
          title="Nenhuma conversa"
          description={q ? "Nenhuma conversa encontrada para esta busca." : EMPTY_TEXT[filter]}
        />
      </div>
    );
  }
  return (
    <nav aria-label="Lista de conversas">
      {conversations.map((conversation) => (
        <ConversationListItem key={conversation.id} conversation={conversation} selected={conversation.id === selectedId} />
      ))}
      {query.hasNextPage ? (
        <div className="p-3">
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {query.isFetchingNextPage ? "Carregando…" : "Carregar mais conversas"}
          </Button>
        </div>
      ) : null}
    </nav>
  );
}
