import { UserRoundIcon } from "lucide-react";

import { initials } from "@/components/layout/user-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import type { Contact } from "@/lib/api/types";
import { cn } from "@/lib/utils";

/** Initials when the contact has a name; a person icon for phone-only leads or while loading. */
export function ContactAvatar({ contact, className }: { contact?: Pick<Contact, "name"> | null; className?: string }) {
  const name = contact?.name?.trim();
  return (
    <Avatar className={cn("size-10 shrink-0", className)}>
      <AvatarFallback className="text-sm">
        {name ? initials(name) : <UserRoundIcon className="size-5 text-muted-foreground" aria-hidden />}
      </AvatarFallback>
    </Avatar>
  );
}
