import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingState } from "@/components/states/states";
import { PublicDocumentVerificationRoute } from "@/features/clinical/public-document-verification";

export const metadata: Metadata = { title: "Verificar documento" };

export default function Page() {
  return (
    <Suspense
      fallback={
        <main className="min-h-dvh bg-background px-4 py-10">
          <div className="mx-auto max-w-2xl">
            <LoadingState rows={3} />
          </div>
        </main>
      }
    >
      <PublicDocumentVerificationRoute />
    </Suspense>
  );
}
