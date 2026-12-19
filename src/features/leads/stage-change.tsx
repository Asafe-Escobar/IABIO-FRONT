"use client";

import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { REASON_REQUIRED, STAGE_LABELS, type Stage } from "@/lib/domain/opportunity";
import { actionErrorMessage } from "@/features/inbox/errors";

import { useChangeStage } from "./hooks";

/**
 * Stage changes shared by the pipeline and the lead panel. LOST and DISQUALIFIED ask for a
 * reason first (the API requires it).
 */
export function useStageChange() {
  const mutation = useChangeStage();
  const [pending, setPending] = useState<{ id: string; stage: Stage } | null>(null);

  const run = (id: string, stage: Stage, reason?: string) =>
    mutation.mutate(
      { id, stage, reason },
      {
        onSuccess: () => toast.success(`Movido para ${STAGE_LABELS[stage]}.`),
        onError: (error) => toast.error("Não foi possível mudar a etapa", { description: actionErrorMessage(error) }),
      },
    );

  const changeStage = (id: string, stage: Stage) => {
    if (REASON_REQUIRED.includes(stage)) setPending({ id, stage });
    else run(id, stage);
  };

  const dialog = (
    <ReasonDialog
      stage={pending?.stage}
      onCancel={() => setPending(null)}
      onConfirm={(reason) => {
        if (pending) run(pending.id, pending.stage, reason);
        setPending(null);
      }}
    />
  );

  return { changeStage, dialog, isPending: mutation.isPending };
}

function ReasonDialog({
  stage,
  onCancel,
  onConfirm,
}: {
  stage: Stage | undefined;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const trimmed = reason.trim();
  return (
    <AlertDialog
      open={stage !== undefined}
      onOpenChange={(open) => {
        if (!open) {
          setReason("");
          onCancel();
        }
      }}
    >
      <AlertDialogContent>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!trimmed) return;
            onConfirm(trimmed);
            setReason("");
          }}
          className="space-y-4"
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Mover para {stage ? STAGE_LABELS[stage] : ""}</AlertDialogTitle>
            <AlertDialogDescription>Informe o motivo. Ele fica registrado na oportunidade.</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="stage-reason">Motivo</Label>
            <Textarea id="stage-reason" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} required />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Cancelar</AlertDialogCancel>
            <Button type="submit" disabled={!trimmed}>
              Confirmar
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
