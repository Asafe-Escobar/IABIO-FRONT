import Link from "next/link";

import { SOURCE_LABELS } from "@/lib/domain/opportunity";
import { cn } from "@/lib/utils";

import { lastActivityAt } from "../cache";
import { contactDisplayName, formatListTime, formatPhone } from "../format";
import { messagePreview } from "../labels";
import type { ConversationListItem as Item } from "../types";
import { ContactAvatar } from "./contact-avatar";
import { StatusBadge } from "./status-badge";

export function ConversationListItem({ conversation, selected }: { conversation: Item; selected: boolean }) {
  const { contact, lastMessage } = conversation;
  const activity = lastActivityAt(conversation);
  const preview = lastMessage
    ? messagePreview({ ...lastMessage, transcription: null })
    : contact.name
      ? formatPhone(contact.phoneE164)
      : "Sem mensagens";

  return (
    <Link
      href={`/inbox/${conversation.id}`}
      aria-current={selected ? "page" : undefined}
      className={cn(
        "flex gap-3 border-b px-5 py-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        selected ? "bg-accent" : "bg-card hover:bg-muted/60",
      )}
    >
      <ContactAvatar contact={contact} />
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-semibold">{contactDisplayName(contact)}</span>
          <time dateTime={activity} className="shrink-0 text-xs text-muted-foreground">
            {formatListTime(activity)}
          </time>
        </div>
        <p className="truncate text-sm text-muted-foreground">{preview}</p>
        <div className="flex items-center gap-2 pt-0.5">
          <StatusBadge status={conversation.status} waitingHuman={conversation.waitingHuman} />
          {conversation.source ? (
            <span className="text-xs text-muted-foreground">{SOURCE_LABELS[conversation.source]}</span>
          ) : null}
        </div>
      </div>
    </Link>
  );
}
