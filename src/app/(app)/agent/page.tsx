import type { Metadata } from "next";

import { PageGuard } from "@/components/layout/page-guard";
import { PageHeader } from "@/components/layout/page-header";
import { KnowledgeBase } from "@/features/knowledge/knowledge-base";

export const metadata: Metadata = { title: "Agente de IA" };

export default function AgentPage() {
  return (
    <PageGuard>
      <div className="space-y-6">
        <PageHeader title="Agente de IA" description="Como a IA atende, qualifica e transfere seus leads." />
        <KnowledgeBase />
      </div>
    </PageGuard>
  );
}
