"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { PageGuard } from "@/components/layout/page-guard";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, describeApiError, unwrap } from "@/lib/api";
import { actionErrorMessage } from "@/features/inbox/errors";

const KEY = ["patients"] as const;
const card = "rounded-2xl border bg-card p-5";

function PatientsContent() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ name: "", phone: "", email: "" });
  const contacts = useQuery({
    queryKey: [...KEY, "contacts", search],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/contacts", { params: { query: { limit: 100, ...(search.trim() ? { q: search.trim() } : {}) } }, signal })),
  });
  const create = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/contacts", { body: { name: form.name.trim(), phone: form.phone.trim(), ...(form.email.trim() ? { email: form.email.trim() } : {}) } })),
    onSuccess: (contact) => {
      setForm({ name: "", phone: "", email: "" });
      void qc.invalidateQueries({ queryKey: KEY });
      toast.success(`${contact.contact.name ?? "Paciente"} cadastrado com dados reais. Já pode receber consultas, prontuário e exames.`);
    },
    onError: (e) => toast.error("Não foi possível cadastrar o paciente", { description: actionErrorMessage(e) }),
  });
  const ready = form.name.trim().length >= 2 && form.phone.trim().length >= 8;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pacientes"
        description="Cadastro real de pacientes da clínica (contato do WhatsApp/CRM). Depois de cadastrar, agende a consulta na Agenda, abra o prontuário no Consultório e libere o acesso ao portal em Usuários."
      />

      <section aria-labelledby="new-patient-heading" className={card}>
        <h2 id="new-patient-heading" className="font-sans text-[15px] font-semibold">Cadastrar paciente</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          O telefone é a chave do paciente no CRM e no WhatsApp (ex.: +5511999990001). Para o acesso ao portal do paciente, um administrador cria o convite em{" "}
          <Link href="/users" className="underline">
            Usuários
          </Link>{" "}
          escolhendo o perfil Paciente vinculado a este contato.
        </p>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1fr_auto] xl:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            if (ready) create.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="patient-name">Nome completo</Label>
            <Input id="patient-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="patient-phone">Telefone (E.164)</Label>
            <Input id="patient-phone" placeholder="+5511987654321" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="patient-email">E-mail (opcional)</Label>
            <Input id="patient-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <Button type="submit" disabled={create.isPending || !ready}>
            {create.isPending ? "Cadastrando…" : "Cadastrar paciente"}
          </Button>
        </form>
      </section>

      <section aria-labelledby="patients-list-heading" className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="patients-list-heading" className="font-sans text-[15px] font-semibold">Pacientes cadastrados</h2>
          <div className="w-full max-w-xs">
            <Label htmlFor="patient-search" className="sr-only">
              Buscar paciente
            </Label>
            <Input id="patient-search" aria-label="Buscar paciente" placeholder="Buscar por nome ou telefone…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        {contacts.isPending ? (
          <LoadingState rows={4} />
        ) : contacts.isError ? (
          <ErrorState description={describeApiError(contacts.error)} onRetry={() => void contacts.refetch()} />
        ) : contacts.data.items.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title={search.trim() ? "Nenhum paciente encontrado" : "Nenhum paciente cadastrado ainda"}
              description={search.trim() ? "Tente outro nome ou telefone." : "Use o formulário acima para cadastrar o primeiro paciente."}
            />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b text-left text-xs text-muted-foreground">
                <tr>
                  <th className="p-2">Nome</th>
                  <th className="p-2">Telefone</th>
                  <th className="p-2">E-mail</th>
                  <th className="p-2">Cadastro</th>
                </tr>
              </thead>
              <tbody>
                {contacts.data.items.map((c) => (
                  <tr key={c.id} className="border-b last:border-0">
                    <td className="p-2 font-medium">{c.name ?? "Sem nome"}</td>
                    <td className="p-2">{c.phoneE164}</td>
                    <td className="p-2 text-muted-foreground">{c.email ?? "—"}</td>
                    <td className="p-2 text-muted-foreground">{new Date(c.createdAt).toLocaleDateString("pt-BR")}</td>
                  </tr>
                ))}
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
