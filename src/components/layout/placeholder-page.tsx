import { ConstructionIcon } from "lucide-react";

import { EmptyState } from "@/components/states/states";

import { PageGuard } from "./page-guard";
import { PageHeader } from "./page-header";

interface PlaceholderPageProps {
  title: string;
  description: string;
  /** What this screen will do once built. */
  upcoming: string;
}

/** Temporary page for screens delivered in later blocks. */
export function PlaceholderPage({ title, description, upcoming }: PlaceholderPageProps) {
  return (
    <PageGuard>
      <div className="space-y-6">
        <PageHeader title={title} description={description} />
        <EmptyState icon={ConstructionIcon} title="Em construção" description={upcoming} />
      </div>
    </PageGuard>
  );
}
