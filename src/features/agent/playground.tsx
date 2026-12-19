"use client";

import { Loader2Icon, RotateCcwIcon, SendHorizontalIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { describeApiError } from "@/lib/api";

import { Card } from "./agent-form";
import { usePlayground } from "./hooks";

type Turn = { role: "lead" | "ai"; text: string };

/** "Testar o agente": runs a real turn on the typed history. Nothing goes to WhatsApp. */
export function Playground() {
  const [history, setHistory] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const run = usePlayground();

  const send = () => {
    const message = text.trim();
    if (!message || run.isPending) return;
    const next = [...history, { role: "lead" as const, text: message }];
    setHistory(next);
    setText("");
    setNote(null);
    run.mutate(next, {
      onSuccess: (result) => {
        setHistory([...next, ...result.replies.map((reply) => ({ role: "ai" as const, text: reply }))]);
        if (result.status === "handoff") setNote(`Transferiria para um atendente${result.handoff ? `: ${result.handoff.summary}` : "."}`);
        else if (result.status === "skipped") setNote("A IA não responderia esta mensagem.");
        else if (result.reviewerVerdict === "rejected" && result.reviewerReason) setNote(`Revisor: ${result.reviewerReason}`);
      },
      onError: (error) => setNote(describeApiError(error)),
    });
  };

  return (
    <Card
      title="Testar o agente"
      aside={
        history.length ? (
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto"
            onClick={() => {
              setHistory([]);
              setNote(null);
            }}
          >
            <RotateCcwIcon aria-hidden />
            Recomeçar
          </Button>
        ) : null
      }
    >
      <div role="log" aria-label="Conversa de teste" aria-live="polite" className="max-h-80 space-y-2 overflow-y-auto">
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">Escreva como se fosse um lead. Nada é enviado pelo WhatsApp.</p>
        ) : null}
        {history.map((turn, index) => (
          <p
            key={index}
            className={
              turn.role === "lead"
                ? "w-fit max-w-[85%] rounded-[14px] rounded-tl-[4px] bg-muted px-3 py-2 text-sm"
                : "ml-auto w-fit max-w-[85%] rounded-[14px] rounded-tr-[4px] bg-ai px-3 py-2 text-sm text-white"
            }
          >
            <span className="sr-only">{turn.role === "lead" ? "Lead: " : "IA: "}</span>
            {turn.text}
          </p>
        ))}
        {run.isPending ? (
          <p className="ml-auto flex w-fit items-center gap-2 text-sm text-muted-foreground">
            <Loader2Icon className="size-4 animate-spin" aria-hidden />A IA está pensando…
          </p>
        ) : null}
      </div>
      {note ? <p className="mt-2 text-xs text-muted-foreground">{note}</p> : null}
      <form
        className="mt-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <Input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Escreva como se fosse um lead"
          aria-label="Mensagem de teste do lead"
          maxLength={2000}
        />
        <Button type="submit" size="icon" aria-label="Enviar mensagem de teste" disabled={!text.trim() || run.isPending}>
          <SendHorizontalIcon aria-hidden />
        </Button>
      </form>
    </Card>
  );
}
