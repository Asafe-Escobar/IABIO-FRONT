import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Campanhas" };

export default function Page() {
  return <PlaceholderPage title="Campanhas" description="Desempenho por campanha de anúncio." upcoming="Em breve." />;
}
