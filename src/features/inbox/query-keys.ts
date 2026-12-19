import type { ConversationFilter } from "./types";

export const inboxKeys = {
  all: ["inbox"] as const,
  lists: () => [...inboxKeys.all, "conversations"] as const,
  list: (filter: ConversationFilter, q: string) => [...inboxKeys.lists(), filter, q] as const,
  counts: () => [...inboxKeys.all, "counts"] as const,
  conversation: (id: string) => [...inboxKeys.all, "conversation", id] as const,
  messages: (conversationId: string) => [...inboxKeys.all, "messages", conversationId] as const,
  contact: (id: string) => ["contacts", id] as const,
  opportunitiesOfContact: (contactId: string) => ["opportunities", "by-contact", contactId] as const,
};
