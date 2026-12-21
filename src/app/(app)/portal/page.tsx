import type { Metadata } from "next";

import { PatientPortalPage } from "@/features/patient/patient-page";

export const metadata: Metadata = { title: "Meu portal" };

export default function Page() {
  return <PatientPortalPage />;
}
