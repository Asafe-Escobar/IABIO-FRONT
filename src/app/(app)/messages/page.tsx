import type { Metadata } from "next";

import { TeamChatPage } from "@/features/care-chat/team-chat-page";

export const metadata: Metadata = { title: "Mensagens" };

export default function Page() {
  return <TeamChatPage />;
}
