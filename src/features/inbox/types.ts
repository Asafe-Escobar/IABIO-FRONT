import type { components, paths } from "@/lib/api/schema";
import type { Conversation } from "@/lib/api/types";

export type ConversationStatus = Conversation["status"];
export type ConversationListItem = components["schemas"]["ConversationListItem"];
export type LastMessage = NonNullable<ConversationListItem["lastMessage"]>;
export type ConversationPage =
  paths["/v1/conversations"]["get"]["responses"][200]["content"]["application/json"];
export type MessagePage =
  paths["/v1/conversations/{id}/messages"]["get"]["responses"][200]["content"]["application/json"];

/** Inbox filters from docs/design: Todas, IA atendendo, Aguardando humano, Comigo. */
export type ConversationFilter = "all" | "ai" | "waiting" | "mine";
export type ConversationCounts =
  paths["/v1/conversations/counts"]["get"]["responses"][200]["content"]["application/json"];
