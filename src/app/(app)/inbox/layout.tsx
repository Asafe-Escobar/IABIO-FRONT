import { Suspense } from "react";

import { InboxLayout } from "@/features/inbox/components/inbox-layout";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense>
      <InboxLayout>{children}</InboxLayout>
    </Suspense>
  );
}
