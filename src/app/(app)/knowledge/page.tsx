import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Base de conhecimento" };

export default function Page() {
  return (
    <PlaceholderPage
      title="Base de conhecimento"
      description="Documentos que a IA consulta para responder."
      upcoming="Aqui ficará a lista de documentos, com criação, edição e exclusão para gestores."
    />
  );
}
