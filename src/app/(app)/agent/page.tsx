import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Agente de IA" };

export default function Page() {
  return <PlaceholderPage title="Agente de IA" description="Critérios de qualificação, score de handoff, base de conhecimento e proteção do número." upcoming="Próximo bloco." />;
}
