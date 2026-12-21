"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { ClipboardListIcon, StethoscopeIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, describeApiError, unwrap } from "@/lib/api";
import { actionErrorMessage } from "@/features/inbox/errors";

import { bodyEntries, SPECIALTY_ASSESSMENT_FIELDS, SPECIALTY_FIELD_LABELS, SPECIALTY_LABELS, SPECIALTY_OPTIONS, SPECIALTY_SHORT_LABELS } from "./clinical-labels";
import { clinicalKeys } from "./query-keys";
import { useInvalidate } from "./use-invalidate";

const card = "rounded-2xl border bg-card p-5";
const emptyCard = "rounded-2xl border-border bg-card";
const pill = "rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground";
const selectClass = "h-9 w-full rounded-md border bg-card px-2 text-sm";

interface ProfessionalOption {
  id: string;
  name: string;
}

export function SpecialtyAssessmentsSection({ pid, professionals }: { pid: string; professionals: ProfessionalOption[] }) {
  const invalidate = useInvalidate();
  const [specialty, setSpecialty] = useState<string>("physician");
  const [assessedAt, setAssessedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");

  const fields = SPECIALTY_ASSESSMENT_FIELDS[specialty] ?? [];

  const list = useQuery({
    queryKey: clinicalKeys.assessments(pid, filter),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET("/v1/clinical/patients/{patientContactId}/specialty-assessments", {
          params: { path: { patientContactId: pid }, query: filter === "all" ? {} : { specialty: filter as "physician" | "nutritionist" | "nurse" | "physiotherapist" } },
          signal,
        }),
      ),
  });

  const add = useMutation({
    mutationFn: () => {
      const filled = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
      return unwrap(
        api.POST("/v1/clinical/patients/{patientContactId}/specialty-assessments", {
          params: { path: { patientContactId: pid } },
          body: {
            specialty: specialty as "physician" | "nutritionist" | "nurse" | "physiotherapist",
            ...(assessedAt ? { assessedAt: new Date(`${assessedAt}T12:00:00`).toISOString() } : {}),
            data: filled,
            ...(notes.trim() ? { notes: notes.trim() } : {}),
          },
        }),
      );
    },
    onSuccess: () => {
      setData({});
      setNotes("");
      setFormError(null);
      invalidate();
      toast.success("Avaliação registrada.");
    },
    onError: (e) => {
      setFormError(actionErrorMessage(e));
      toast.error("Não foi possível salvar a avaliação", { description: actionErrorMessage(e) });
    },
  });

  const submit = () => {
    if (!Object.values(data).some((v) => v.trim())) {
      setFormError("Informe ao menos um campo da avaliação.");
      return;
    }
    setFormError(null);
    add.mutate();
  };

  const changeSpecialty = (value: string) => {
    setSpecialty(value);
    setData({});
    setFormError(null);
  };

  return (
    <div className="space-y-4">
      <div className={card}>
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-700" aria-hidden>
            <StethoscopeIcon className="size-5" />
          </span>
          <div>
            <h3 className="font-sans text-[15px] font-semibold">Nova avaliação por especialidade</h3>
            <p className="mt-1 text-xs text-muted-foreground">O formulário se adapta à especialidade escolhida: medicina, nutrição, fisioterapia e enfermagem.</p>
          </div>
        </div>
        {formError ? (
          <div role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {formError}
          </div>
        ) : null}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="assessment-specialty">Especialidade</Label>
            <select id="assessment-specialty" aria-label="Especialidade da avaliação" className={selectClass} value={specialty} onChange={(e) => changeSpecialty(e.target.value)}>
              {SPECIALTY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="assessment-date">Data da avaliação</Label>
            <Input id="assessment-date" aria-label="Data da avaliação" type="date" value={assessedAt} onChange={(e) => setAssessedAt(e.target.value)} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="assessment-notes">Observações (opcional)</Label>
            <Input id="assessment-notes" aria-label="Observações da avaliação" placeholder="Síntese ou encaminhamentos" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {fields.map((field) => (
            <div key={field.key} className="space-y-1.5">
              <Label htmlFor={`assessment-${field.key}`}>{field.label}</Label>
              <Textarea
                id={`assessment-${field.key}`}
                aria-label={field.label}
                rows={3}
                placeholder={field.placeholder}
                value={data[field.key] ?? ""}
                onChange={(e) => {
                  setData((current) => ({ ...current, [field.key]: e.target.value }));
                  if (formError) setFormError(null);
                }}
              />
            </div>
          ))}
        </div>
        <div className="mt-4 flex justify-end">
          <Button onClick={submit} disabled={add.isPending}>
            <ClipboardListIcon aria-hidden />
            {add.isPending ? "Salvando…" : "Registrar avaliação"}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-sans text-[15px] font-semibold">Avaliações registradas</h3>
        <div className="flex items-center gap-2">
          <Label htmlFor="assessment-filter" className="text-xs">
            Filtrar por especialidade
          </Label>
          <select id="assessment-filter" aria-label="Filtrar avaliações por especialidade" className="h-9 rounded-md border bg-card px-2 text-sm" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">Todas as especialidades</option>
            {SPECIALTY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {list.isPending ? (
        <LoadingState rows={2} />
      ) : list.isError ? (
        <ErrorState description={describeApiError(list.error)} onRetry={() => void list.refetch()} />
      ) : list.data.items.length === 0 ? (
        <EmptyState
          icon={StethoscopeIcon}
          title="Sem avaliações"
          description={filter === "all" ? "Registre a primeira avaliação estruturada deste paciente." : "Nenhuma avaliação desta especialidade ainda."}
          action={
            filter !== "all" ? (
              <Button size="sm" variant="outline" onClick={() => setFilter("all")}>
                Ver todas as especialidades
              </Button>
            ) : (
              <Button size="sm" onClick={() => document.getElementById(`assessment-${fields[0]?.key ?? "anamnese"}`)?.focus()}>
                Registrar primeira avaliação
              </Button>
            )
          }
          className={emptyCard}
        />
      ) : (
        <div className="space-y-3">
          {list.data.items.map((assessment) => {
            const entries = bodyEntries(assessment.data, SPECIALTY_FIELD_LABELS);
            const professional = professionals.find((p) => p.id === assessment.professionalUserId)?.name;
            return (
              <article key={assessment.id} className={card}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-violet-500/10 px-2.5 py-0.5 text-xs font-semibold text-violet-700">{SPECIALTY_SHORT_LABELS[assessment.specialty] ?? assessment.specialty}</span>
                    <span className="text-xs text-muted-foreground">{new Date(assessment.assessedAt).toLocaleDateString("pt-BR")}</span>
                  </div>
                  <span className={pill}>{professional ?? SPECIALTY_LABELS[assessment.specialty] ?? assessment.specialty}</span>
                </div>
                <dl className="mt-3 space-y-2 text-sm">
                  {entries.map((entry) => (
                    <div key={entry.key}>
                      <dt className="text-xs font-medium text-muted-foreground">{entry.label}</dt>
                      <dd className="whitespace-pre-line">{entry.value}</dd>
                    </div>
                  ))}
                </dl>
                {assessment.notes ? <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-xs">Observações: {assessment.notes}</p> : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
