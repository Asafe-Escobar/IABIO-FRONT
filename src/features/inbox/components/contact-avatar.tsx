import { UserRoundIcon } from "lucide-react";

import { initials } from "@/components/layout/user-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import type { Contact } from "@/lib/api/types";
import { cn } from "@/lib/utils";

const PALETTE = ["bg-ai-soft", "bg-warning-soft", "bg-success-soft", "bg-pink-100", "bg-muted"];

function tint(seed: string): string {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return PALETTE[Math.abs(hash) % PALETTE.length]!;
}

/** Initials on a soft color (docs/design); a person icon for phone-only leads. */
export function ContactAvatar({
  contact,
  className,
}: {
  contact?: Pick<Contact, "name" | "phoneE164"> | null;
  className?: string;
}) {
  const name = contact?.name?.trim();
  return (
    <Avatar className={cn("size-10 shrink-0", className)}>
      <AvatarFallback className={cn("text-sm font-semibold text-foreground", tint(contact?.phoneE164 ?? ""))}>
        {name ? initials(name) : <UserRoundIcon className="size-5 text-muted-foreground" aria-hidden />}
      </AvatarFallback>
    </Avatar>
  );
}
