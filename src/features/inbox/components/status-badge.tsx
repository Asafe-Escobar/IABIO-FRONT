import { BotIcon, CheckCircle2Icon, HeadsetIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

import { STATUS_LABELS } from "../labels";
import type { ConversationStatus } from "../types";

const STYLES: Record<ConversationStatus, string> = {
  ai: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-200",
  human: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  closed: "border-border bg-muted text-muted-foreground",
};

const ICONS = { ai: BotIcon, human: HeadsetIcon, closed: CheckCircle2Icon } as const;

export function StatusBadge({ status, className }: { status: ConversationStatus; className?: string }) {
  const Icon = ICONS[status];
  return (
    <Badge variant="outline" className={cn("gap-1 font-medium", STYLES[status], className)}>
      <Icon className="size-3" aria-hidden />
      {STATUS_LABELS[status]}
    </Badge>
  );
}
