"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";

import { api, unwrap } from "@/lib/api";
import type { Contact, Conversation, Message, Opportunity } from "@/lib/api/types";
import { pickOpenOpportunity } from "@/lib/domain/opportunity";

import { mergeContact, mergeConversation, mergeMessage, upsertMessage } from "./cache";
import { inboxKeys } from "./query-keys";
import type { ConversationFilter, ConversationPage, ConversationStatus, MessagePage } from "./types";

export const CONVERSATIONS_PAGE_SIZE = 30;
export const MESSAGES_PAGE_SIZE = 50;

export function useConversationList(filter: ConversationFilter, q: string) {
  return useInfiniteQuery({
    queryKey: inboxKeys.list(filter, q),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        api.GET("/v1/conversations", {
          params: {
            query: {
              limit: CONVERSATIONS_PAGE_SIZE,
              offset: pageParam,
              ...(filter === "ai" ? { status: "ai" as const } : {}),
              ...(filter === "waiting" || filter === "mine" ? { view: filter } : {}),
              ...(q ? { q } : {}),
            },
          },
          signal,
        }),
      ),
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce((count, page) => count + page.items.length, 0);
      return loaded < lastPage.total && lastPage.items.length > 0 ? loaded : undefined;
    },
    staleTime: 0,
  });
}

export function useConversationCounts() {
  return useQuery({
    queryKey: inboxKeys.counts(),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/conversations/counts", { signal })),
    staleTime: 10_000,
  });
}

export function useConversation(id: string) {
  return useQuery({
    queryKey: inboxKeys.conversation(id),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/conversations/{id}", { params: { path: { id } }, signal })),
    staleTime: 0,
  });
}

/** Contact of the open conversation (list items already embed name/phone/opt-out). */
export function useContact(id: string | undefined) {
  return useQuery({
    queryKey: inboxKeys.contact(id ?? "none"),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/contacts/{id}", { params: { path: { id: id! } }, signal })),
    enabled: Boolean(id),
    staleTime: 5 * 60_000,
  });
}

/** Open opportunity of the contact (owner, stage, score), as the API's ownership rule sees it. */
export function useOpenOpportunity(contactId: string | undefined) {
  return useQuery({
    queryKey: inboxKeys.opportunitiesOfContact(contactId ?? "none"),
    queryFn: ({ signal }) =>
      unwrap(api.GET("/v1/opportunities", { params: { query: { contactId: contactId!, limit: 100 } }, signal })),
    enabled: Boolean(contactId),
    select: (page) => pickOpenOpportunity(page.items) ?? null,
    staleTime: 30_000,
  });
}

export function applyOpportunity(queryClient: QC, opportunity: Opportunity) {
  const key = inboxKeys.opportunitiesOfContact(opportunity.contactId);
  const current = queryClient.getQueryData<{ items: Opportunity[]; total: number }>(key);
  if (!current) return;
  const exists = current.items.some((item) => item.id === opportunity.id);
  queryClient.setQueryData(key, {
    items: exists
      ? current.items.map((item) => (item.id === opportunity.id ? opportunity : item))
      : [opportunity, ...current.items],
    total: exists ? current.total : current.total + 1,
  });
}

export function useMessages(conversationId: string) {
  return useInfiniteQuery({
    queryKey: inboxKeys.messages(conversationId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      unwrap(
        api.GET("/v1/conversations/{id}/messages", {
          params: {
            path: { id: conversationId },
            query: { limit: MESSAGES_PAGE_SIZE, ...(pageParam ? { before: pageParam } : {}) },
          },
          signal,
        }),
      ),
    // Backward pagination: the next page is older than the oldest message received.
    getNextPageParam: (lastPage) =>
      lastPage.items.length >= MESSAGES_PAGE_SIZE ? lastPage.items[0]?.createdAt : undefined,
    staleTime: 0,
  });
}

type QC = ReturnType<typeof useQueryClient>;
type ListData = InfiniteData<ConversationPage, number>;

function listQueries(queryClient: QC) {
  return queryClient.getQueriesData<ListData>({ queryKey: inboxKeys.lists() });
}

/** Writes a fresh conversation into the detail cache and every list cache. */
export function applyConversation(queryClient: QC, conversation: Conversation) {
  queryClient.setQueryData(inboxKeys.conversation(conversation.id), conversation);
  for (const [key, current] of listQueries(queryClient)) {
    const [, , filter, q] = key as ReturnType<typeof inboxKeys.list>;
    const { data, missing } = mergeConversation(current, conversation, filter as ConversationFilter);
    // Waiting/mine depend on handoffs and ownership: refetch. Search lists cannot tell a match.
    if (filter === "waiting" || filter === "mine" || (missing && !q)) void queryClient.invalidateQueries({ queryKey: key });
    else queryClient.setQueryData(key, data);
  }
  void queryClient.invalidateQueries({ queryKey: inboxKeys.counts() });
}

/** Upserts a message in its thread and as lastMessage in the lists; refetches lists that miss it. */
export function applyMessage(queryClient: QC, message: Message) {
  queryClient.setQueryData<InfiniteData<MessagePage, string | undefined>>(
    inboxKeys.messages(message.conversationId),
    (data) => upsertMessage(data, message),
  );
  let known = false;
  for (const [key, current] of listQueries(queryClient)) {
    const { data, found } = mergeMessage(current, message);
    known ||= found;
    queryClient.setQueryData(key, data);
  }
  if (!known) {
    void queryClient.invalidateQueries({ queryKey: inboxKeys.lists() });
    void queryClient.invalidateQueries({ queryKey: inboxKeys.counts() });
  }
}

export function applyContact(queryClient: QC, contact: Contact) {
  queryClient.setQueryData(inboxKeys.contact(contact.id), contact);
  for (const [key, current] of listQueries(queryClient)) queryClient.setQueryData(key, mergeContact(current, contact));
}

export function useSetConversationStatus(conversationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (status: ConversationStatus) =>
      unwrap(api.PATCH("/v1/conversations/{id}/status", { params: { path: { id: conversationId } }, body: { status } })),
    onSuccess: (conversation) => {
      applyConversation(queryClient, conversation);
      void queryClient.invalidateQueries({ queryKey: inboxKeys.opportunitiesOfContact(conversation.contactId) });
    },
  });
}

export function useSendMessage(conversationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (text: string) =>
      unwrap(api.POST("/v1/conversations/{id}/messages", { params: { path: { id: conversationId } }, body: { text } })),
    onSuccess: (message) => applyMessage(queryClient, message),
    // The message may exist even when the answer was lost (gateway slow or down): reload the thread.
    onError: () => void queryClient.invalidateQueries({ queryKey: inboxKeys.messages(conversationId) }),
  });
}
