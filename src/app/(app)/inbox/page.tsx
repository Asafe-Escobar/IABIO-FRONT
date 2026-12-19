import { MessagesSquareIcon } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Inbox" };

export default function InboxPage() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 bg-muted/40 p-6 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-background text-muted-foreground">
        <MessagesSquareIcon className="size-6" aria-hidden />
      </div>
      <h2 className="text-base font-semibold">Selecione uma conversa</h2>
      <p className="max-w-sm text-sm text-muted-foreground">
        Escolha uma conversa na lista para ver as mensagens, o resumo da IA e assumir o atendimento.
      </p>
    </div>
  );
}
