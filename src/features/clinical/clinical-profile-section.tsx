"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { ClipboardListIcon, UserRoundIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, describeApiError, unwrap } from "@/lib/api";
import type { paths } from "@/lib/api/schema";
import { actionErrorMessage } from "@/features/inbox/errors";

import { clinicalKeys } from "./query-keys";
import { useInvalidate } from "./use-invalidate";

type ClinicalProfile = NonNullable<paths["/v1/clinical/patients/{patientContactId}/clinical-profile"]["get"]["responses"][200]["content"]["application/json"]>;

const card = "rounded-2xl border bg-card p-5";
const BLOOD_TYPES = ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const linesToList = (value: string) =>
  [...new Set(value.split(/[\n,;]/).map((s) => s.trim()).filter(Boolean))];

function ProfileForm({ pid, initial }: { pid: string; initial: ClinicalProfile | null }) {
  const invalidate = useInvalidate();
  const [form, setForm] = useState({
    bloodType: initial?.bloodType ?? "",
    chronicConditions: (initial?.chronicConditions ?? []).join("\n"),
    surgeries: (initial?.surgeries ?? []).join("\n"),
    familyHistory: initial?.familyHistory ?? "",
    currentMedications: (initial?.currentMedications ?? []).join("\n"),
    lifestyle: initial?.lifestyle ?? "",
    gynecologicalObstetricHistory: initial?.gynecologicalObstetricHistory ?? "",
    notes: initial?.notes ?? "",
  });
  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PUT("/v1/clinical/patients/{patientContactId}/clinical-profile", {
          params: { path: { patientContactId: pid } },
          body: {
            bloodType: form.bloodType || null,
            chronicConditions: linesToList(form.chronicConditions),
            surgeries: linesToList(form.surgeries),
            familyHistory: form.familyHistory.trim() || null,
            currentMedications: linesToList(form.currentMedications),
            lifestyle: form.lifestyle.trim() || null,
            gynecologicalObstetricHistory: form.gynecologicalObstetricHistory.trim() || null,
            notes: form.notes.trim() || null,
          },
        }),
      ),
    onSuccess: () => {
      invalidate();
      toast.success("Perfil clínico salvo.");
    },
    onError: (e) => toast.error("Não foi possível salvar o perfil clínico", { description: actionErrorMessage(e) }),
  });

  return (
    <div className="space-y-4">
      <div className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-700" aria-hidden>
              <UserRoundIcon className="size-5" />
            </span>
            <div>
              <h3 className="font-sans text-[15px] font-semibold">Perfil clínico do paciente</h3>
              <p className="mt-1 text-xs text-muted-foreground">Um único perfil por paciente (upsert com auditoria): antecedentes, medicações, estilo de vida e histórico ginecológico/obstétrico.</p>
            </div>
          </div>
          {initial ? <span className="text-xs text-muted-foreground">Atualizado em {new Date(initial.updatedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span> : null}
        </div>
        {!initial ? (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-dashed bg-muted/30 px-3 py-2.5 text-sm text-muted-foreground">
            <ClipboardListIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            Nenhum perfil clínico registrado ainda. Preencha os campos abaixo e salve para criar o perfil.
          </div>
        ) : null}

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="profile-blood">Tipo sanguíneo</Label>
            <select id="profile-blood" aria-label="Tipo sanguíneo" className="h-9 w-full rounded-md border bg-card px-2 text-sm" value={form.bloodType} onChange={(e) => setForm({ ...form, bloodType: e.target.value })}>
              {BLOOD_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type || "Não informado"}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5 sm:col-span-1 lg:col-span-2">
            <Label htmlFor="profile-chronic">Condições crônicas (uma por linha)</Label>
            <Textarea id="profile-chronic" aria-label="Condições crônicas" rows={2} placeholder="Ex.: Hipertensão arterial" value={form.chronicConditions} onChange={(e) => setForm({ ...form, chronicConditions: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profile-surgeries">Cirurgias (uma por linha)</Label>
            <Textarea id="profile-surgeries" aria-label="Cirurgias" rows={2} placeholder="Ex.: Apendicectomia em 2015" value={form.surgeries} onChange={(e) => setForm({ ...form, surgeries: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profile-meds">Medicações em uso (uma por linha)</Label>
            <Textarea id="profile-meds" aria-label="Medicações em uso" rows={2} placeholder="Ex.: Losartana 50 mg" value={form.currentMedications} onChange={(e) => setForm({ ...form, currentMedications: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profile-lifestyle">Estilo de vida</Label>
            <Textarea id="profile-lifestyle" aria-label="Estilo de vida" rows={2} placeholder="Sono, alimentação, atividade física, tabagismo, álcool…" value={form.lifestyle} onChange={(e) => setForm({ ...form, lifestyle: e.target.value })} />
          </div>
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
            <Label htmlFor="profile-family">Histórico familiar</Label>
            <Textarea id="profile-family" aria-label="Histórico familiar" rows={2} placeholder="Doenças relevantes na família" value={form.familyHistory} onChange={(e) => setForm({ ...form, familyHistory: e.target.value })} />
          </div>
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-2">
            <Label htmlFor="profile-gyn">Histórico ginecológico e obstétrico</Label>
            <Textarea id="profile-gyn" aria-label="Histórico ginecológico e obstétrico" rows={2} placeholder="Menarca, gestações, partos, contracepção…" value={form.gynecologicalObstetricHistory} onChange={(e) => setForm({ ...form, gynecologicalObstetricHistory: e.target.value })} />
          </div>
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
            <Label htmlFor="profile-notes">Observações do perfil clínico</Label>
            <Textarea id="profile-notes" aria-label="Observações do perfil clínico" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? "Salvando…" : "Salvar perfil clínico"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ClinicalProfileSection({ pid }: { pid: string }) {
  const profile = useQuery({
    queryKey: clinicalKeys.clinicalProfile(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/clinical-profile", { params: { path: { patientContactId: pid } }, signal })),
  });
  if (profile.isPending) return <LoadingState rows={3} />;
  if (profile.isError) return <ErrorState description={describeApiError(profile.error)} onRetry={() => void profile.refetch()} />;
  const initial = profile.data ?? null;
  return <ProfileForm key={`${initial?.id ?? "new"}-${initial?.updatedAt ?? "empty"}`} pid={pid} initial={initial} />;
}
