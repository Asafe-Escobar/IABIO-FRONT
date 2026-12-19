import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Inbox" };

export default function Page() {
  return (
    <PlaceholderPage
      title="Inbox"
      description="Conversas do WhatsApp com leads, IA e atendentes."
      upcoming="Aqui ficarão a lista de conversas, as mensagens em tempo real, o resumo da IA e o botão para assumir a conversa."
    />
  );
}
