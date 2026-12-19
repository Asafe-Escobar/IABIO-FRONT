"use client";

import { useParams } from "next/navigation";

import { PageGuard } from "@/components/layout/page-guard";

import { ConversationView } from "./conversation-view";

export function ConversationRoute() {
  const { conversationId } = useParams<{ conversationId: string }>();
  return (
    <PageGuard>
      <ConversationView key={conversationId} conversationId={conversationId} />
    </PageGuard>
  );
}
