"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { ActivityIcon, HeartPulseIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, describeApiError, unwrap } from "@/lib/api";
import { actionErrorMessage } from "@/features/inbox/errors";
import { cn } from "@/lib/utils";

import { clinicalKeys } from "./query-keys";
import { useInvalidate } from "./use-invalidate";

const card = "rounded-2xl border bg-card p-5";
const emptyCard = "rounded-2xl border-border bg-card";
const pill = "rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground";

const LIMITS = {
  systolic: { label: "PA sistólica", min: 60, max: 260, unit: "mmHg" },
  diastolic: { label: "PA diastólica", min: 30, max: 180, unit: "mmHg" },
  heartRate: { label: "Frequência cardíaca", min: 20, max: 250, unit: "bpm" },
  respiratoryRate: { label: "Frequência respiratória", min: 4, max: 80, unit: "rpm" },
  temperatureC: { label: "Temperatura", min: 30, max: 45, unit: "°C" },
  oxygenSaturation: { label: "Saturação de oxigênio", min: 50, max: 100, unit: "%" },
  weightKg: { label: "Peso", min: 1, max: 500, unit: "kg" },
  heightCm: { label: "Altura", min: 20, max: 300, unit: "cm" },
  painScale: { label: "Dor", min: 0, max: 10, unit: "" },
} as const;

type NumericKey = keyof typeof LIMITS;

const NUMERIC_FIELDS: { key: NumericKey; label: string; aria: string; placeholder: string; step?: string; id?: string }[] = [
  { key: "systolic", label: "PA sistólica (mmHg)", aria: "Pressão sistólica", placeholder: "120", id: "vital-systolic" },
  { key: "diastolic", label: "PA diastólica (mmHg)", aria: "Pressão diastólica", placeholder: "80" },
  { key: "heartRate", label: "FC (bpm)", aria: "Frequência cardíaca", placeholder: "72" },
  { key: "respiratoryRate", label: "FR (rpm)", aria: "Frequência respiratória", placeholder: "16" },
  { key: "temperatureC", label: "Temperatura (°C)", aria: "Temperatura", placeholder: "36.5", step: "0.1" },
  { key: "oxygenSaturation", label: "SpO2 (%)", aria: "Saturação de oxigênio", placeholder: "98" },
  { key: "weightKg", label: "Peso (kg)", aria: "Peso (kg)", placeholder: "72.5", step: "0.1" },
  { key: "heightCm", label: "Altura (cm)", aria: "Altura (cm)", placeholder: "170", step: "0.1" },
  { key: "painScale", label: "Dor (0–10)", aria: "Dor (0 a 10)", placeholder: "0" },
];

function localDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function calcBmi(weightRaw: string, heightRaw: string): number | null {
  const weight = Number(weightRaw);
  const height = Number(heightRaw);
  if (!weightRaw.trim() || !heightRaw.trim() || !Number.isFinite(weight) || !Number.isFinite(height) || weight <= 0 || height <= 0) return null;
  return Math.round((weight / (height / 100) ** 2) * 100) / 100;
}

export function bmiCategory(bmi: number): string {
  if (bmi < 18.5) return "Abaixo do peso";
  if (bmi < 25) return "Eutrófico";
  if (bmi < 30) return "Sobrepeso";
  if (bmi < 35) return "Obesidade grau I";
  if (bmi < 40) return "Obesidade grau II";
  return "Obesidade grau III";
}

const emptyForm = () => ({
  measuredAt: localDateTime(new Date()),
  systolic: "",
  diastolic: "",
  heartRate: "",
  respiratoryRate: "",
  temperatureC: "",
  oxygenSaturation: "",
  weightKg: "",
  heightCm: "",
  painScale: "",
  notes: "",
});

type VitalForm = ReturnType<typeof emptyForm>;

function fieldError(form: VitalForm): string | null {
  const filled = (Object.keys(LIMITS) as NumericKey[]).filter((key) => form[key].trim() !== "");
  if (filled.length === 0) return "Informe ao menos um sinal vital.";
  for (const key of filled) {
    const value = Number(form[key]);
    const limit = LIMITS[key]!;
    if (!Number.isFinite(value)) return `${limit.label} inválido.`;
    if (value < limit.min || value > limit.max) return `${limit.label} deve estar entre ${limit.min} e ${limit.max}${limit.unit ? ` ${limit.unit}` : ""}.`;
  }
  const bmi = calcBmi(form.weightKg, form.heightCm);
  if (bmi != null && (bmi < 5 || bmi > 200)) return "IMC fora de faixa plausível.";
  return null;
}

export function VitalSignsSection({ pid }: { pid: string }) {
  const invalidate = useInvalidate();
  const list = useQuery({
    queryKey: clinicalKeys.vitalSigns(pid),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/clinical/patients/{patientContactId}/vital-signs", { params: { path: { patientContactId: pid } }, signal })),
  });
  const [form, setForm] = useState<VitalForm>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const add = useMutation({
    mutationFn: (body: Record<string, number | string>) =>
      unwrap(api.POST("/v1/clinical/patients/{patientContactId}/vital-signs", { params: { path: { patientContactId: pid } }, body: body as never })),
    onSuccess: () => {
      setForm({ ...emptyForm(), measuredAt: form.measuredAt });
      setFormError(null);
      invalidate();
      toast.success("Sinais vitais registrados. IMC calculado automaticamente.");
    },
    onError: (e) => {
      setFormError(actionErrorMessage(e));
      toast.error("Não foi possível salvar os sinais vitais", { description: actionErrorMessage(e) });
    },
  });
  const previewBmi = calcBmi(form.weightKg, form.heightCm);

  const submit = () => {
    const error = fieldError(form);
    setFormError(error);
    if (error) return;
    const body: Record<string, number | string> = {};
    for (const key of Object.keys(LIMITS) as NumericKey[]) {
      if (form[key].trim() !== "") body[key] = Number(form[key]);
    }
    if (form.measuredAt) body.measuredAt = new Date(form.measuredAt).toISOString();
    if (form.notes.trim()) body.notes = form.notes.trim();
    add.mutate(body);
  };

  return (
    <div className="space-y-4">
      <div className={card}>
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/10 text-rose-700" aria-hidden>
            <HeartPulseIcon className="size-5" />
          </span>
          <div>
            <h3 className="font-sans text-[15px] font-semibold">Registrar sinais vitais</h3>
            <p className="mt-1 text-xs text-muted-foreground">Pressão, frequência, temperatura, saturação, peso, altura e dor. O IMC é calculado automaticamente quando peso e altura são informados.</p>
          </div>
        </div>
        {formError ? (
          <div role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {formError}
          </div>
        ) : null}
        <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="space-y-1.5">
            <Label htmlFor="vital-measured">Data da medição</Label>
            <Input id="vital-measured" aria-label="Data da medição" type="datetime-local" value={form.measuredAt} onChange={(e) => setForm({ ...form, measuredAt: e.target.value })} />
          </div>
          {NUMERIC_FIELDS.map((field) => (
            <div key={field.key} className="space-y-1.5">
              <Label htmlFor={field.id ?? `vital-${field.key}`}>{field.label}</Label>
              <Input
                id={field.id ?? `vital-${field.key}`}
                aria-label={field.aria}
                type="number"
                step={field.step ?? "1"}
                min={LIMITS[field.key]!.min}
                max={LIMITS[field.key]!.max}
                placeholder={field.placeholder}
                value={form[field.key]}
                onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
              />
            </div>
          ))}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="vital-notes">Observações (opcional)</Label>
            <Input id="vital-notes" aria-label="Observações dos sinais vitais" placeholder="Ex.: paciente em repouso, consciente e orientado" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {previewBmi != null ? (
              <span className="text-xs text-muted-foreground">
                IMC estimado: <strong className="text-foreground tabular-nums">{previewBmi.toLocaleString("pt-BR")}</strong> · {bmiCategory(previewBmi)}
              </span>
            ) : null}
            <Button onClick={submit} disabled={add.isPending}>
              <ActivityIcon aria-hidden />
              {add.isPending ? "Registrando…" : "Registrar sinais vitais"}
            </Button>
          </div>
        </div>
      </div>

      {list.isPending ? (
        <LoadingState rows={2} />
      ) : list.isError ? (
        <ErrorState description={describeApiError(list.error)} onRetry={() => void list.refetch()} />
      ) : list.data.items.length === 0 ? (
        <EmptyState
          icon={HeartPulseIcon}
          title="Sem sinais vitais"
          description="Registre a primeira aferição para acompanhar pressão, frequência, temperatura, saturação e IMC."
          action={<Button size="sm" onClick={() => document.getElementById("vital-systolic")?.focus()}>Registrar primeira medida</Button>}
          className={emptyCard}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
              <tr>
                <th className="p-3">Data</th>
                <th className="p-3">PA</th>
                <th className="p-3">FC</th>
                <th className="p-3">FR</th>
                <th className="p-3">Temp.</th>
                <th className="p-3">SpO2</th>
                <th className="p-3">Peso</th>
                <th className="p-3">Altura</th>
                <th className="p-3">IMC</th>
                <th className="p-3">Dor</th>
                <th className="p-3">Observações</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((v) => (
                <tr key={v.id} className="border-b last:border-0">
                  <td className="p-3 whitespace-nowrap">{new Date(v.measuredAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</td>
                  <td className="p-3 tabular-nums">{v.systolic != null || v.diastolic != null ? `${v.systolic ?? "—"}/${v.diastolic ?? "—"} mmHg` : "—"}</td>
                  <td className="p-3 tabular-nums">{v.heartRate != null ? `${v.heartRate} bpm` : "—"}</td>
                  <td className="p-3 tabular-nums">{v.respiratoryRate != null ? `${v.respiratoryRate} rpm` : "—"}</td>
                  <td className="p-3 tabular-nums">{v.temperatureC != null ? `${v.temperatureC} °C` : "—"}</td>
                  <td className="p-3 tabular-nums">{v.oxygenSaturation != null ? `${v.oxygenSaturation}%` : "—"}</td>
                  <td className="p-3 tabular-nums">{v.weightKg != null ? `${v.weightKg} kg` : "—"}</td>
                  <td className="p-3 tabular-nums">{v.heightCm != null ? `${v.heightCm} cm` : "—"}</td>
                  <td className="p-3">
                    {v.bmi != null ? (
                      <span className={cn(pill, "tabular-nums")}>
                        {v.bmi.toLocaleString("pt-BR")} · {bmiCategory(v.bmi)}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="p-3 tabular-nums">{v.painScale != null ? `${v.painScale}/10` : "—"}</td>
                  <td className="p-3 text-xs text-muted-foreground">{v.notes ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
