import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Números WhatsApp" };

export default function Page() {
  return <PlaceholderPage title="Números WhatsApp" description="Status dos números, rampa de volume e eventos do Number Guard." upcoming="Próximo bloco." />;
}
