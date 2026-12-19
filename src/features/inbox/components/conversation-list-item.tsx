import Link from "next/link";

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
        "flex gap-3 border-b px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        selected ? "bg-accent" : "hover:bg-accent/50",
      )}
    >
      <ContactAvatar contact={contact} />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-medium">{contactDisplayName(contact)}</span>
          <time dateTime={activity} className="shrink-0 text-xs text-muted-foreground">
            {formatListTime(activity)}
          </time>
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-xs text-muted-foreground">{preview}</p>
          <StatusBadge status={conversation.status} className="shrink-0" />
        </div>
      </div>
    </Link>
  );
}
