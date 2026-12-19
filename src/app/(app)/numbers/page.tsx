import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Saúde dos números" };

export default function Page() {
  return (
    <PlaceholderPage
      title="Saúde dos números"
      description="Status dos números de WhatsApp, rampa de volume e eventos do Number Guard."
      upcoming="Esta tela depende de um serviço ainda não construído (gateway)."
    />
  );
}
