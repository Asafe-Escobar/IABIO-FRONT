/** Pure helpers that merge realtime events and mutation results into TanStack Query caches. */
import type { InfiniteData } from "@tanstack/react-query";

import type { Contact, Conversation, Message } from "@/lib/api/types";

import type { ConversationFilter, ConversationListItem, ConversationPage, MessagePage } from "./types";

type List<P> = InfiniteData<ConversationPage, P> | undefined;

const time = (iso: string) => Date.parse(iso);
const byCreatedAt = (a: Message, b: Message) => time(a.createdAt) - time(b.createdAt) || a.id.localeCompare(b.id);

/** Messages are paged backwards: pages[0] holds the newest. Upserts by id. */
const DELIVERY_RANK: Record<Message["deliveryStatus"], number> = {
  received: 0,
  queued: 1,
  sent: 2,
  delivered: 3,
  read: 4,
  failed: 5,
  blocked: 5,
};

/**
 * The POST answer (queued) can land after message.updated (sent/failed): a delivery status
 * never goes back, and failed/blocked are final.
 */
export function mergeDelivery<T extends Pick<Message, "deliveryStatus">>(current: Pick<Message, "deliveryStatus">, incoming: T): T {
  return DELIVERY_RANK[incoming.deliveryStatus] < DELIVERY_RANK[current.deliveryStatus]
    ? { ...incoming, deliveryStatus: current.deliveryStatus }
    : incoming;
}

export function upsertMessage<P>(
  data: InfiniteData<MessagePage, P> | undefined,
  message: Message,
): InfiniteData<MessagePage, P> | undefined {
  if (!data) return data;
  let found = false;
  const pages = data.pages.map((page) => {
    if (!page.items.some((item) => item.id === message.id)) return page;
    found = true;
    return { ...page, items: page.items.map((item) => (item.id === message.id ? mergeDelivery(item, message) : item)) };
  });
  if (found) return { ...data, pages };
  const [newest, ...rest] = data.pages;
  return { ...data, pages: [{ items: [...(newest?.items ?? []), message].sort(byCreatedAt) }, ...rest] };
}

export function flattenMessages(data: InfiniteData<MessagePage, unknown> | undefined): Message[] {
  return data ? [...data.pages].reverse().flatMap((page) => page.items) : [];
}

function mapItems<P>(data: List<P>, fn: (item: ConversationListItem) => ConversationListItem | null) {
  if (!data) return { data, found: false };
  let found = false;
  const pages = data.pages.map((page) => {
    const items: ConversationListItem[] = [];
    for (const item of page.items) {
      const next = fn(item);
      if (next !== item) found = true;
      if (next) items.push(next);
    }
    return found ? { ...page, items } : page;
  });
  return { data: found ? { ...data, pages } : data, found };
}

/**
 * Merges a conversation (realtime payloads carry no contact/lastMessage) into a list.
 * `missing` = it belongs to this list but is not loaded, so the caller should refetch.
 */
export function mergeConversation<P>(data: List<P>, conversation: Conversation, filter: ConversationFilter) {
  // "waiting"/"mine" depend on data the payload lacks: callers refetch those lists instead.
  const matches = filter === "all" || (filter === "ai" ? conversation.status === "ai" : true);
  const result = mapItems(data, (item) =>
    item.id !== conversation.id ? item : matches ? { ...item, ...conversation } : null,
  );
  return { data: result.data, missing: !result.found && matches };
}

/** Sets lastMessage of the conversation when the message is newer. `found` = conversation loaded. */
export function mergeMessage<P>(data: List<P>, message: Message) {
  let loaded = false;
  const result = mapItems(data, (item) => {
    if (item.id !== message.conversationId) return item;
    loaded = true;
    const current = item.lastMessage;
    if (current && current.id !== message.id && time(current.createdAt) > time(message.createdAt)) return item;
    const { id, text, type, direction, author, createdAt } = message;
    const deliveryStatus =
      current?.id === id ? mergeDelivery(current, message).deliveryStatus : message.deliveryStatus;
    return { ...item, lastMessage: { id, text, type, direction, author, deliveryStatus, createdAt } };
  });
  return { data: result.data, found: loaded };
}

export function mergeContact<P>(data: List<P>, contact: Contact) {
  const { id, name, phoneE164, optedOut } = contact;
  return mapItems(data, (item) => (item.contactId === id ? { ...item, contact: { id, name, phoneE164, optedOut } } : item)).data;
}

export function lastActivityAt(item: ConversationListItem): string {
  return [item.lastMessage?.createdAt, item.lastInboundAt, item.lastOutboundAt, item.createdAt]
    .filter((value): value is string => Boolean(value))
    .reduce((latest, value) => (time(value) > time(latest) ? value : latest));
}

/** Loaded conversations, deduplicated, newest activity first. */
export function sortConversations(data: List<unknown>): ConversationListItem[] {
  const byId = new Map<string, ConversationListItem>();
  for (const page of data?.pages ?? []) for (const item of page.items) if (!byId.has(item.id)) byId.set(item.id, item);
  return [...byId.values()].sort((a, b) => time(lastActivityAt(b)) - time(lastActivityAt(a)));
}
