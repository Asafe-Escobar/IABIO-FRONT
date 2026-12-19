"use client";

import { Fragment, useLayoutEffect, useRef } from "react";

import { ErrorState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { describeApiError } from "@/lib/api";

import { flattenMessages } from "../cache";
import { formatDayLabel, isSameDay } from "../format";
import { useMessages } from "../hooks";
import { MessageBubble } from "./message-bubble";

const NEAR_BOTTOM_PX = 120;

export function MessageList({ conversationId, currentUserId }: { conversationId: string; currentUserId: string }) {
  const query = useMessages(conversationId);
  const messages = flattenMessages(query.data);
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const edgesRef = useRef<{ first?: string; last?: string; height: number }>({ height: 0 });

  const firstId = messages[0]?.id;
  const last = messages[messages.length - 1];

  // Keep the view anchored: stick to the bottom for new messages (when already there, or when the
  // current user sent it) and keep the position when older messages are prepended.
  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const previous = edgesRef.current;
    if (previous.first && firstId !== previous.first && last?.id === previous.last) {
      element.scrollTop += element.scrollHeight - previous.height;
    } else if (last && last.id !== previous.last) {
      const own = last.author === "human" && last.authorUserId === currentUserId;
      if (!previous.last || nearBottomRef.current || own) element.scrollTop = element.scrollHeight;
    }
    edgesRef.current = { first: firstId, last: last?.id, height: element.scrollHeight };
  }, [firstId, last, currentUserId]);

  const onScroll = () => {
    const element = scrollRef.current;
    if (!element) return;
    nearBottomRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < NEAR_BOTTOM_PX;
    edgesRef.current.height = element.scrollHeight;
  };

  return (
    <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto bg-muted/40 px-3 py-4 sm:px-6">
      {query.isPending ? (
        <div role="status" aria-live="polite" className="space-y-3">
          <span className="sr-only">Carregando mensagens…</span>
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className={index % 2 ? "flex justify-end" : "flex"}>
              <Skeleton className="h-12 w-2/3 max-w-sm" />
            </div>
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState
          title="Não foi possível carregar as mensagens"
          description={describeApiError(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          {query.hasNextPage ? (
            <div className="mb-4 flex justify-center">
              <Button
                variant="outline"
                size="sm"
                disabled={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
              >
                {query.isFetchingNextPage ? "Carregando…" : "Carregar mensagens anteriores"}
              </Button>
            </div>
          ) : null}
          {messages.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Nenhuma mensagem nesta conversa ainda.</p>
          ) : (
            <div role="log" aria-label="Mensagens" className="space-y-2">
              {messages.map((message, index) => {
                const previous = messages[index - 1];
                const newDay = !previous || !isSameDay(previous.createdAt, message.createdAt);
                return (
                  <Fragment key={message.id}>
                    {newDay ? (
                      <div className="flex justify-center py-2">
                        <span className="rounded-full bg-background px-3 py-1 text-xs text-muted-foreground shadow-xs">
                          {formatDayLabel(message.createdAt)}
                        </span>
                      </div>
                    ) : null}
                    <MessageBubble message={message} currentUserId={currentUserId} />
                  </Fragment>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
