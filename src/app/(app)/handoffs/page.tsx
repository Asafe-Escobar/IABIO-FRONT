import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Handoffs" };

export default function Page() {
  return (
    <PlaceholderPage
      title="Handoffs"
      description="Leads que a IA passou para um atendente."
      upcoming="Aqui ficará a fila de handoffs pendentes, com resumo da IA e botão para aceitar."
    />
  );
}
