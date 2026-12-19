import { BotMessageSquareIcon } from "lucide-react";

export function Brand() {
  return (
    <span className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <BotMessageSquareIcon className="size-4" aria-hidden />
      </span>
      IABIO
    </span>
  );
}
