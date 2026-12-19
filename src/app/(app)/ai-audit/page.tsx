import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Auditoria da IA" };

export default function Page() {
  return (
    <PlaceholderPage
      title="Auditoria da IA"
      description="Raciocínio e ferramentas usadas pela IA em cada turno."
      upcoming="Esta tela depende de um serviço ainda não construído (agent-worker)."
    />
  );
}
