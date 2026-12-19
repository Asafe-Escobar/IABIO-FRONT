import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Funil" };

export default function Page() {
  return (
    <PlaceholderPage
      title="Funil"
      description="Oportunidades por etapa do funil."
      upcoming="Aqui ficará o kanban das etapas, de Novo a Nutrição. Perdido e Desqualificado exigirão motivo."
    />
  );
}
