import type { Metadata } from "next";

import { ClinicalPage } from "@/features/clinical/clinical-page";

export const metadata: Metadata = { title: "Consultório" };

export default function Page() {
  return <ClinicalPage />;
}
