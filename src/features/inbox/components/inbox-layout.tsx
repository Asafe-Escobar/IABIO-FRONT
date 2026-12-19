"use client";

import { useParams } from "next/navigation";

import { PageGuard } from "@/components/layout/page-guard";
import { cn } from "@/lib/utils";

import { InboxProvider } from "../inbox-provider";
import { ConversationList } from "./conversation-list";

/**
 * Two panes like WhatsApp Web: list on the left, open conversation on the right. On small screens
 * only one pane shows: the list at /inbox, the conversation at /inbox/<id>.
 */
export function InboxLayout({ children }: { children: React.ReactNode }) {
  const params = useParams<{ conversationId?: string }>();
  const selectedId = params.conversationId;

  return (
    <InboxProvider>
      <div className="-m-4 flex h-[calc(100dvh-3.5rem)] min-h-0 sm:-m-6">
        <div
          className={cn(
            "min-h-0 w-full border-r lg:block lg:w-80 lg:shrink-0 xl:w-96",
            selectedId ? "hidden" : "block",
          )}
        >
          <PageGuard>
            <ConversationList selectedId={selectedId} />
          </PageGuard>
        </div>
        <div className={cn("min-h-0 min-w-0 flex-1 lg:block", selectedId ? "block" : "hidden")}>{children}</div>
      </div>
    </InboxProvider>
  );
}
