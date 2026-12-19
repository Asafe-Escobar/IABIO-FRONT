"use client";

import { useQueryClient } from "@tanstack/react-query";

import { useHandoffRealtime } from "@/features/handoffs/hooks";
import { useRealtimeEvent } from "@/lib/realtime/realtime-provider";

import { applyContact, applyConversation, applyMessage, applyOpportunity } from "./hooks";

/** Keeps the inbox live: merges Socket.IO events into the query caches. */
export function InboxProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  useHandoffRealtime();
  useRealtimeEvent("message.created", (message) => applyMessage(queryClient, message));
  useRealtimeEvent("message.updated", (message) => applyMessage(queryClient, message));
  useRealtimeEvent("conversation.updated", (conversation) => applyConversation(queryClient, conversation));
  useRealtimeEvent("contact.updated", (contact) => applyContact(queryClient, contact));
  useRealtimeEvent("opportunity.updated", (opportunity) => applyOpportunity(queryClient, opportunity));
  return children;
}
