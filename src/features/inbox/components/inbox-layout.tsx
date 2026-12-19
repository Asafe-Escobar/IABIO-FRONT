"use client";

import { SearchIcon } from "lucide-react";
import { useParams } from "next/navigation";
import { useDeferredValue, useState } from "react";

import { PageGuard } from "@/components/layout/page-guard";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { useConversationCounts } from "../hooks";
import { InboxProvider } from "../inbox-provider";
import { FILTER_LABELS } from "../labels";
import type { ConversationFilter } from "../types";
import { ConversationList } from "./conversation-list";

const FILTERS: ConversationFilter[] = ["all", "ai", "waiting", "mine"];

function FilterPills({ value, onChange }: { value: ConversationFilter; onChange: (value: ConversationFilter) => void }) {
  const counts = useConversationCounts().data;
  return (
    <div role="group" aria-label="Filtrar conversas" className="flex gap-2 overflow-x-auto">
      {FILTERS.map((filter) => {
        const active = filter === value;
        const count = counts?.[filter];
        return (
          <button
            key={filter}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(filter)}
            className={cn(
              "h-8 shrink-0 rounded-full border px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
              active ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-muted",
            )}
          >
            {FILTER_LABELS[filter]}
            {count !== undefined ? ` · ${count}` : ""}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Inbox from docs/design: header (title, filters, search), list, conversation (with lead panel).
 * On small screens only one pane shows: the list at /inbox, the conversation at /inbox/<id>.
 */
export function InboxLayout({ children }: { children: React.ReactNode }) {
  const params = useParams<{ conversationId?: string }>();
  const selectedId = params.conversationId;
  const [filter, setFilter] = useState<ConversationFilter>("all");
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());

  return (
    <InboxProvider>
      <div className="-m-4 flex h-[calc(100dvh-3.5rem)] min-h-0 flex-col sm:-m-6 lg:-m-7 lg:h-dvh">
        <div className={cn("flex-wrap items-center gap-x-4 gap-y-3 border-b bg-background px-5 py-4 lg:flex lg:px-7", selectedId ? "hidden" : "flex")}>
          <h1 className="text-2xl font-semibold">Inbox</h1>
          <PageGuard>
            <FilterPills value={filter} onChange={setFilter} />
          </PageGuard>
          <div className="relative w-full sm:ml-auto sm:w-72">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar nome ou telefone"
              aria-label="Buscar conversas por nome ou telefone"
              className="h-10 bg-card pl-9"
              maxLength={100}
            />
          </div>
        </div>
        <div className="flex min-h-0 flex-1">
          <div
            className={cn(
              "min-h-0 w-full overflow-y-auto border-r bg-card lg:block lg:w-[340px] lg:shrink-0",
              selectedId ? "hidden" : "block",
            )}
          >
            <PageGuard>
              <ConversationList selectedId={selectedId} filter={filter} q={q} />
            </PageGuard>
          </div>
          <div className={cn("min-h-0 min-w-0 flex-1 lg:block", selectedId ? "block" : "hidden")}>{children}</div>
        </div>
      </div>
    </InboxProvider>
  );
}
