import type { Metadata } from "next";

import { OnboardingPage } from "@/features/onboarding/onboarding-wizard";

export const metadata: Metadata = { title: "Formulário do cérebro" };

export default function Page() {
  return <OnboardingPage />;
}
