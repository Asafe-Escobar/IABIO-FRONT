import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Configuração do agente" };

export default function Page() {
  return (
    <PlaceholderPage
      title="Configuração do agente"
      description="Critérios de qualificação, horário de atendimento e comportamento da IA."
      upcoming="Esta tela depende de um serviço ainda não construído (agent-worker)."
    />
  );
}
