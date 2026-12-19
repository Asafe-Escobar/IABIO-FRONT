"use client";

import { MessagesSquareIcon, SearchIcon } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { EmptyState, ErrorState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { describeApiError } from "@/lib/api";

import { sortConversations } from "../cache";
import { useConversationList } from "../hooks";
import { FILTER_LABELS } from "../labels";
import type { ConversationFilter } from "../types";
import { ConversationListItem } from "./conversation-list-item";

const FILTERS: ConversationFilter[] = ["all", "ai", "human", "closed"];

const EMPTY_TEXT: Record<ConversationFilter, string> = {
  all: "Quando um lead mandar mensagem no WhatsApp, a conversa aparece aqui.",
  ai: "Nenhuma conversa sendo atendida pela IA agora.",
  human: "Nenhuma conversa com atendente agora.",
  closed: "Nenhuma conversa encerrada.",
};

function ListSkeleton() {
  return (
    <div role="status" aria-live="polite" className="divide-y">
      <span className="sr-only">Carregando conversas…</span>
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="flex gap-3 px-3 py-3">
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

export function ConversationList({ selectedId }: { selectedId?: string }) {
  const [filter, setFilter] = useState<ConversationFilter>("all");
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());
  const query = useConversationList(filter, q);
  const conversations = sortConversations(query.data);

  return (
    <section aria-labelledby="inbox-list-title" className="flex h-full min-h-0 flex-col">
      <div className="space-y-3 border-b p-3">
        <h1 id="inbox-list-title" className="text-lg font-semibold">
          Conversas
        </h1>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nome ou telefone"
            aria-label="Buscar conversas por nome ou telefone"
            className="pl-8"
            maxLength={100}
          />
        </div>
        <Tabs value={filter} onValueChange={(value) => setFilter(value as ConversationFilter)}>
          <TabsList className="grid w-full grid-cols-4" aria-label="Filtrar conversas">
            {FILTERS.map((value) => (
              <TabsTrigger key={value} value={value} className="px-1 text-xs">
                {FILTER_LABELS[value]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {query.isPending ? (
          <ListSkeleton />
        ) : query.isError ? (
          <div className="p-3">
            <ErrorState description={describeApiError(query.error)} onRetry={() => void query.refetch()} />
          </div>
        ) : conversations.length === 0 ? (
          <div className="p-3">
            <EmptyState
              icon={MessagesSquareIcon}
              title="Nenhuma conversa"
              description={q ? "Nenhuma conversa encontrada para esta busca." : EMPTY_TEXT[filter]}
            />
          </div>
        ) : (
          <nav aria-label="Lista de conversas">
            {conversations.map((conversation) => (
              <ConversationListItem
                key={conversation.id}
                conversation={conversation}
                selected={conversation.id === selectedId}
              />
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
        )}
      </div>
    </section>
  );
}
