import type { Metadata } from "next";

import { AiChatPage } from "@/features/ai-chat/ai-chat-page";

export const metadata: Metadata = { title: "Assistente IA" };

export default function Page() {
  return <AiChatPage />;
}
