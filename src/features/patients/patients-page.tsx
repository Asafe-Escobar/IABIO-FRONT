"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDownIcon, ChevronUpIcon, UserPlusIcon } from "lucide-react";
import Link from "next/link";
import { Fragment, useState } from "react";
import { toast } from "sonner";

import { PageGuard } from "@/components/layout/page-guard";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, describeApiError, unwrap } from "@/lib/api";
import type { paths } from "@/lib/api/schema";
import { actionErrorMessage } from "@/features/inbox/errors";
import { cn } from "@/lib/utils";

import {
  buildContactPayload,
  emptyPatientForm,
  formatBirthDate,
  formatCep,
  formatCpf,
  SEX_LABELS,
  SEX_OPTIONS,
  validatePatientForm,
  type PatientFormErrors,
  type PatientRegistrationForm,
} from "./registration";

const KEY = ["patients"] as const;
const card = "rounded-2xl border bg-card p-5";
const sectionTitle = "text-xs font-semibold uppercase tracking-wider text-muted-foreground";

function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

function Field({ label, htmlFor, error, children, className }: { label: string; htmlFor: string; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      <FieldError id={`${htmlFor}-error`} message={error} />
    </div>
  );
}

function contactAddressLine(address: { cep?: string | null; street?: string | null; number?: string | null; complement?: string | null; district?: string | null; city?: string | null; state?: string | null } | null | undefined): string {
  if (!address) return "Não informado";
  const street = [address.street, address.number].filter(Boolean).join(", ");
  const parts = [street, address.complement, address.district, [address.city, address.state].filter(Boolean).join("/"), address.cep ? `CEP ${formatCep(address.cep)}` : null].filter(Boolean);
  return parts.length ? parts.join(" · ") : "Não informado";
}

type Contact = paths["/v1/contacts"]["get"]["responses"][200]["content"]["application/json"]["items"][number];

function PatientDetails({ contact }: { contact: Contact }) {
  const items = [
    { label: "E-mail", value: contact.email ?? "Não informado" },
    { label: "Sexo", value: contact.sex ? (SEX_LABELS[contact.sex] ?? contact.sex) : "Não informado" },
    { label: "Data de nascimento", value: formatBirthDate(contact.birthDate) },
    { label: "CPF", value: contact.cpf ? formatCpf(contact.cpf) : "Não informado" },
    { label: "Endereço", value: contactAddressLine(contact.address) },
    { label: "Responsável legal", value: contact.guardianName ? `${contact.guardianName}${contact.guardianPhone ? ` · ${contact.guardianPhone}` : ""}` : "Não informado" },
    {
      label: "Contato de emergência",
      value: contact.emergencyContactName ? `${contact.emergencyContactName}${contact.emergencyContactPhone ? ` · ${contact.emergencyContactPhone}` : ""}` : "Não informado",
    },
    {
      label: "Convênio",
      value: contact.insuranceName ? `${contact.insuranceName}${contact.insuranceNumber ? ` · carteirinha ${contact.insuranceNumber}` : ""}` : "Não informado",
    },
  ];
  return (
    <dl className="grid gap-3 rounded-xl bg-muted/40 p-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{item.label}</dt>
          <dd className="mt-0.5 break-words">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function PatientsContent() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<PatientRegistrationForm>(emptyPatientForm);
  const [errors, setErrors] = useState<PatientFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const contacts = useQuery({
    queryKey: [...KEY, "contacts", search],
    queryFn: ({ signal }) =>
      unwrap(api.GET("/v1/contacts", { params: { query: { limit: 100, ...(search.trim() ? { q: search.trim() } : {}) } }, signal })),
  });
  const create = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/contacts", { body: buildContactPayload(form) })),
    onSuccess: (contact) => {
      setForm(emptyPatientForm());
      setErrors({});
      setFormError(null);
      void qc.invalidateQueries({ queryKey: KEY });
      toast.success(`${contact.contact.name ?? "Paciente"} cadastrado com dados reais. Já pode receber consultas, prontuário e exames.`);
    },
    onError: (e) => {
      const message = actionErrorMessage(e);
      setFormError(message);
      toast.error("Não foi possível cadastrar o paciente", { description: message });
    },
  });

  const set = <K extends keyof PatientRegistrationForm>(key: K, value: PatientRegistrationForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (key in errors) setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const setAddress = (key: keyof PatientRegistrationForm["address"], value: string) => {
    setForm((current) => ({ ...current, address: { ...current.address, [key]: value } }));
    if (errors.address) setErrors((current) => ({ ...current, address: undefined }));
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const nextErrors = validatePatientForm(form);
    setErrors(nextErrors);
    const first = Object.values(nextErrors).find(Boolean);
    if (first) {
      setFormError(first);
      return;
    }
    create.mutate();
  };

  const items = contacts.data?.items ?? [];
  const hasErrors = Object.keys(errors).length > 0;
  const ready = form.name.trim().length >= 2 && form.phone.replace(/\D/g, "").length >= 8;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pacientes"
        description="Cadastro completo de pacientes da clínica (contato do WhatsApp/CRM). Depois de cadastrar, agende a consulta na Agenda, abra o prontuário no Consultório e libere o acesso ao portal em Usuários."
      />

      <section aria-labelledby="new-patient-heading" className={card}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 id="new-patient-heading" className="font-sans text-[15px] font-semibold">Cadastrar paciente</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              O telefone é a chave do paciente no CRM e no WhatsApp (ex.: +5511999990001). Para o acesso ao portal do paciente, um administrador cria o convite em{" "}
              <Link href="/users" className="underline">
                Usuários
              </Link>{" "}
              escolhendo o perfil Paciente vinculado a este contato.
            </p>
          </div>
        </div>

        {formError ? (
          <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
            {formError}
          </div>
        ) : null}

        <form className="mt-4 space-y-5" noValidate onSubmit={submit}>
          <fieldset className="space-y-3">
            <legend className={sectionTitle}>Dados pessoais</legend>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <Field label="Nome completo" htmlFor="patient-name" error={errors.name}>
                <Input id="patient-name" value={form.name} aria-invalid={Boolean(errors.name)} onChange={(e) => set("name", e.target.value)} />
              </Field>
              <Field label="Telefone (E.164)" htmlFor="patient-phone" error={errors.phone}>
                <Input id="patient-phone" placeholder="+5511987654321" value={form.phone} aria-invalid={Boolean(errors.phone)} onChange={(e) => set("phone", e.target.value)} />
              </Field>
              <Field label="E-mail (opcional)" htmlFor="patient-email" error={errors.email}>
                <Input id="patient-email" type="email" value={form.email} aria-invalid={Boolean(errors.email)} onChange={(e) => set("email", e.target.value)} />
              </Field>
              <Field label="CPF (opcional)" htmlFor="patient-cpf" error={errors.cpf}>
                <Input id="patient-cpf" inputMode="numeric" placeholder="000.000.000-00" value={form.cpf} aria-invalid={Boolean(errors.cpf)} onChange={(e) => set("cpf", e.target.value)} />
              </Field>
              <Field label="Data de nascimento (opcional)" htmlFor="patient-birth" error={errors.birthDate}>
                <Input id="patient-birth" type="date" value={form.birthDate} aria-invalid={Boolean(errors.birthDate)} onChange={(e) => set("birthDate", e.target.value)} />
              </Field>
              <Field label="Sexo (opcional)" htmlFor="patient-sex">
                <select
                  id="patient-sex"
                  aria-label="Sexo"
                  className="h-9 w-full rounded-md border bg-card px-2 text-sm"
                  value={form.sex}
                  onChange={(e) => set("sex", e.target.value as PatientRegistrationForm["sex"])}
                >
                  {SEX_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </fieldset>

          <fieldset className="space-y-3 border-t pt-4">
            <legend className={sectionTitle}>Endereço (opcional)</legend>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Field label="CEP" htmlFor="patient-cep">
                <Input id="patient-cep" inputMode="numeric" placeholder="00000-000" value={form.address.cep} onChange={(e) => setAddress("cep", e.target.value)} />
              </Field>
              <Field label="Rua" htmlFor="patient-street" className="sm:col-span-1 xl:col-span-2">
                <Input id="patient-street" value={form.address.street} onChange={(e) => setAddress("street", e.target.value)} />
              </Field>
              <Field label="Número" htmlFor="patient-number">
                <Input id="patient-number" value={form.address.number} onChange={(e) => setAddress("number", e.target.value)} />
              </Field>
              <Field label="Complemento" htmlFor="patient-complement">
                <Input id="patient-complement" value={form.address.complement} onChange={(e) => setAddress("complement", e.target.value)} />
              </Field>
              <Field label="Bairro" htmlFor="patient-district">
                <Input id="patient-district" value={form.address.district} onChange={(e) => setAddress("district", e.target.value)} />
              </Field>
              <Field label="Cidade" htmlFor="patient-city">
                <Input id="patient-city" value={form.address.city} onChange={(e) => setAddress("city", e.target.value)} />
              </Field>
              <Field label="UF" htmlFor="patient-state">
                <Input id="patient-state" maxLength={2} placeholder="SP" value={form.address.state} onChange={(e) => setAddress("state", e.target.value.toUpperCase())} />
              </Field>
            </div>
            <FieldError message={errors.address} />
          </fieldset>

          <fieldset className="space-y-3 border-t pt-4">
            <legend className={sectionTitle}>Responsável legal e contato de emergência (opcional)</legend>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Field label="Responsável legal" htmlFor="patient-guardian">
                <Input id="patient-guardian" value={form.guardianName} onChange={(e) => set("guardianName", e.target.value)} />
              </Field>
              <Field label="Telefone do responsável" htmlFor="patient-guardian-phone">
                <Input id="patient-guardian-phone" value={form.guardianPhone} onChange={(e) => set("guardianPhone", e.target.value)} />
              </Field>
              <Field label="Contato de emergência" htmlFor="patient-emergency">
                <Input id="patient-emergency" value={form.emergencyContactName} onChange={(e) => set("emergencyContactName", e.target.value)} />
              </Field>
              <Field label="Telefone de emergência" htmlFor="patient-emergency-phone">
                <Input id="patient-emergency-phone" value={form.emergencyContactPhone} onChange={(e) => set("emergencyContactPhone", e.target.value)} />
              </Field>
            </div>
          </fieldset>

          <fieldset className="space-y-3 border-t pt-4">
            <legend className={sectionTitle}>Convênio (opcional)</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Convênio" htmlFor="patient-insurance">
                <Input id="patient-insurance" placeholder="Ex.: Unimed" value={form.insuranceName} onChange={(e) => set("insuranceName", e.target.value)} />
              </Field>
              <Field label="Número da carteirinha" htmlFor="patient-insurance-number">
                <Input id="patient-insurance-number" value={form.insuranceNumber} onChange={(e) => set("insuranceNumber", e.target.value)} />
              </Field>
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
            {hasErrors ? <span className="mr-auto text-xs text-destructive">Revise os campos destacados.</span> : null}
            <Button type="submit" disabled={create.isPending || !ready}>
              <UserPlusIcon aria-hidden />
              {create.isPending ? "Cadastrando…" : "Cadastrar paciente"}
            </Button>
          </div>
        </form>
      </section>

      <section aria-labelledby="patients-list-heading" className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="patients-list-heading" className="font-sans text-[15px] font-semibold">Pacientes cadastrados</h2>
          <div className="w-full max-w-xs">
            <Label htmlFor="patient-search" className="sr-only">
              Buscar paciente
            </Label>
            <Input id="patient-search" aria-label="Buscar paciente" placeholder="Buscar por nome, telefone ou CPF…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        {contacts.isPending ? (
          <LoadingState rows={4} />
        ) : contacts.isError ? (
          <ErrorState description={describeApiError(contacts.error)} onRetry={() => void contacts.refetch()} />
        ) : items.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title={search.trim() ? "Nenhum paciente encontrado" : "Nenhum paciente cadastrado ainda"}
              description={search.trim() ? "Tente outro nome, telefone ou CPF." : "Use o formulário acima para cadastrar o primeiro paciente."}
            />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="border-b text-left text-xs text-muted-foreground">
                <tr>
                  <th className="p-2">Nome</th>
                  <th className="p-2">CPF</th>
                  <th className="p-2">Telefone</th>
                  <th className="p-2">E-mail</th>
                  <th className="p-2">Nascimento</th>
                  <th className="p-2">Convênio</th>
                  <th className="p-2">Cadastro</th>
                  <th className="p-2 text-right">Detalhes</th>
                </tr>
              </thead>
              <tbody>
                {items.map((c) => {
                  const open = expanded === c.id;
                  return (
                    <Fragment key={c.id}>
                      <tr className="border-b align-top last:border-0">
                        <td className="p-2 font-medium">{c.name ?? "Sem nome"}</td>
                        <td className="p-2 tabular-nums">{c.cpf ? formatCpf(c.cpf) : "—"}</td>
                        <td className="p-2">{c.phoneE164}</td>
                        <td className="p-2 text-muted-foreground">{c.email ?? "—"}</td>
                        <td className="p-2 text-muted-foreground">{formatBirthDate(c.birthDate)}</td>
                        <td className="p-2 text-muted-foreground">{c.insuranceName ?? "—"}</td>
                        <td className="p-2 text-muted-foreground">{new Date(c.createdAt).toLocaleDateString("pt-BR")}</td>
                        <td className="p-2">
                          <div className="flex justify-end">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 gap-1 px-2 text-primary hover:bg-primary/10"
                              aria-expanded={open}
                              onClick={() => setExpanded(open ? null : c.id)}
                            >
                              {open ? "Ocultar" : "Ver dados"}
                              {open ? <ChevronUpIcon className="size-3.5" aria-hidden /> : <ChevronDownIcon className="size-3.5" aria-hidden />}
                            </Button>
                          </div>
                        </td>
                      </tr>
                      {open ? (
                        <tr className="border-b last:border-0">
                          <td colSpan={8} className="px-2 pb-3">
                            <PatientDetails contact={c} />
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function PatientsPage() {
  return (
    <PageGuard>
      <PatientsContent />
    </PageGuard>
  );
}
