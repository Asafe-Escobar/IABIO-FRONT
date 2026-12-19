import type { Metadata } from "next";
import { Suspense } from "react";

import { ConversationRoute } from "@/features/inbox/components/conversation-route";

export const metadata: Metadata = { title: "Conversa" };

export default function ConversationPage() {
  return (
    <Suspense>
      <ConversationRoute />
    </Suspense>
  );
}
