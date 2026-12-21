"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { api, unwrap } from "@/lib/api";
import { actionErrorMessage } from "@/features/inbox/errors";

export type AppointmentStatus = "scheduled" | "confirmed" | "attended" | "cancelled" | "no_show";

export const APPOINTMENT_TYPE_LABELS: Record<string, string> = {
  first_visit: "1ª consulta",
  return: "Retorno",
  bioimpedance: "Bioimpedância",
  other: "Consulta",
};

export const APPOINTMENT_STATUS_LABELS: Record<string, string> = {
  scheduled: "Agendada",
  confirmed: "Confirmada",
  attended: "Compareceu",
  cancelled: "Cancelada",
  no_show: "Faltou",
};

export const APPOINTMENT_STATUS_SUCCESS: Record<AppointmentStatus, string> = {
  scheduled: "Consulta reaberta como agendada.",
  confirmed: "Consulta confirmada.",
  attended: "Presença registrada.",
  cancelled: "Consulta cancelada.",
  no_show: "Falta registrada.",
};

/** Quick status transition via PATCH /v1/appointments/{id}; refreshes dashboard, agenda and clinical timelines. */
export function useUpdateAppointmentStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; status: AppointmentStatus }) =>
      unwrap(api.PATCH("/v1/appointments/{id}", { params: { path: { id: v.id } }, body: { status: v.status } })),
    onSuccess: (_data, v) => {
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      void qc.invalidateQueries({ queryKey: ["agenda"] });
      void qc.invalidateQueries({ queryKey: ["clinical"] });
      toast.success(APPOINTMENT_STATUS_SUCCESS[v.status]);
    },
    onError: (e) => toast.error("Não foi possível atualizar a consulta", { description: actionErrorMessage(e) }),
  });
}

export function AppointmentStatusActions({ appointmentId, status }: { appointmentId: string; status: string }) {
  const update = useUpdateAppointmentStatus();
  if (status === "attended" || status === "no_show" || status === "cancelled") return null;
  const run = (next: AppointmentStatus) => update.mutate({ id: appointmentId, status: next });
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {status === "scheduled" ? (
        <Button size="xs" variant="outline" disabled={update.isPending} onClick={() => run("confirmed")}>
          Confirmar
        </Button>
      ) : null}
      <Button size="xs" variant="outline" disabled={update.isPending} onClick={() => run("attended")}>
        Compareceu
      </Button>
      <Button size="xs" variant="outline" disabled={update.isPending} onClick={() => run("no_show")}>
        Faltou
      </Button>
      <Button size="xs" variant="outline" className="text-destructive hover:text-destructive" disabled={update.isPending} onClick={() => run("cancelled")}>
        Cancelar
      </Button>
    </div>
  );
}
