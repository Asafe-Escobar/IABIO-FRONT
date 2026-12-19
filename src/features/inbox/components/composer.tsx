"use client";

import { Loader2Icon, SendHorizontalIcon } from "lucide-react";
import { useId } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

import { actionErrorMessage } from "../errors";
import { useSendMessage } from "../hooks";

export const MAX_MESSAGE_LENGTH = 4096;

interface ComposerProps {
  conversationId: string;
  /** Why sending is not possible right now, or null when it is. */
  blockedReason: React.ReactNode | null;
  /** Draft text, owned by the conversation view so the AI suggestion can fill it. */
  text: string;
  onTextChange: (text: string) => void;
}

export function Composer({ conversationId, blockedReason, text, onTextChange: setText }: ComposerProps) {
  const send = useSendMessage(conversationId);
  const hintId = useId();
  const trimmed = text.trim();
  const tooLong = text.length > MAX_MESSAGE_LENGTH;
  const canSend = !blockedReason && trimmed.length > 0 && !tooLong && !send.isPending;

  const submit = () => {
    if (!canSend) return;
    send.mutate(trimmed, {
      onSuccess: () => setText(""),
      onError: (error) => toast.error("Mensagem não enviada", { description: actionErrorMessage(error) }),
    });
  };

  if (blockedReason) {
    // docs/design: the input stays visible, disabled, with the reason as its text.
    return (
      <div className="flex items-center gap-2 border-t bg-card px-3 py-3 sm:px-5">
        <p role="status" className="min-h-10 flex-1 rounded-lg border bg-muted/50 px-3 py-2.5 text-sm text-muted-foreground">
          {blockedReason}
        </p>
        <Button type="button" size="icon" variant="secondary" disabled aria-label="Enviar mensagem">
          <SendHorizontalIcon aria-hidden />
        </Button>
      </div>
    );
  }

  return (
    <form
      className="border-t bg-card px-3 py-3 sm:px-5"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex items-end gap-2">
        <label htmlFor={`${hintId}-input`} className="sr-only">
          Mensagem para o lead
        </label>
        <Textarea
          id={`${hintId}-input`}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit();
            }
          }}
          placeholder="Escreva uma mensagem"
          rows={1}
          aria-describedby={hintId}
          aria-invalid={tooLong || undefined}
          className="max-h-40 min-h-10 resize-none"
        />
        <Button type="submit" size="icon" disabled={!canSend} aria-label="Enviar mensagem">
          {send.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : <SendHorizontalIcon aria-hidden />}
        </Button>
      </div>
      <p id={hintId} className="mt-1.5 flex justify-between gap-2 text-xs text-muted-foreground">
        <span>Enter envia, Shift+Enter quebra a linha. O envio passa pela fila do número.</span>
        {text.length > MAX_MESSAGE_LENGTH - 500 ? (
          <span className={tooLong ? "font-medium text-destructive" : undefined}>
            {text.length}/{MAX_MESSAGE_LENGTH}
          </span>
        ) : null}
      </p>
    </form>
  );
}
