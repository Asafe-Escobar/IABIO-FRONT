import type { Metadata } from "next";
import { Suspense } from "react";

import { LeadRecordRoute } from "@/features/leads/lead-record";

export const metadata: Metadata = { title: "Ficha do lead" };

export default function LeadRecordPage() {
  return (
    <Suspense>
      <LeadRecordRoute />
    </Suspense>
  );
}
