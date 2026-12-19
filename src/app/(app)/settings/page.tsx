import type { Metadata } from "next";

import { PageGuard } from "@/components/layout/page-guard";
import { PageHeader } from "@/components/layout/page-header";
import { Connectors } from "@/features/settings/connectors";
import { McpServers } from "@/features/settings/mcp-servers";

export const metadata: Metadata = { title: "Configuração" };

export default function SettingsPage() {
  return (
    <PageGuard>
      <div className="space-y-8">
        <PageHeader title="Configuração" description="Conectores e servidores MCP. Só administradores alteram." />
        <Connectors />
        <McpServers />
      </div>
    </PageGuard>
  );
}
