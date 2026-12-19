import type { Metadata } from "next";

import { PlaceholderPage } from "@/components/layout/placeholder-page";

export const metadata: Metadata = { title: "Usuários" };

export default function Page() {
  return (
    <PlaceholderPage
      title="Usuários"
      description="Pessoas com acesso ao painel e seus perfis."
      upcoming="Aqui ficará a lista de usuários, com convite, troca de perfil e desativação."
    />
  );
}
