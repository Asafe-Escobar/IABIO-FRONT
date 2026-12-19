import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Leads" };

export default function Page() {
  return (
    <PlaceholderPage
      title="Leads"
      description="Contatos e oportunidades."
      upcoming="Aqui ficará a ficha do lead: contato, oportunidade, qualificações, score, anúncio de origem e histórico."
    />
  );
}
