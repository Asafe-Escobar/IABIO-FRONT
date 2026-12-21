import type { Metadata } from "next";

import { ProfessionalSignup } from "@/features/professionals/professional-signup";

export const metadata: Metadata = { title: "Cadastro de profissional" };

export default function Page() {
  return <ProfessionalSignup />;
}
