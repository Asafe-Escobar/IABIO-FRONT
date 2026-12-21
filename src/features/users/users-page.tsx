"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { PageGuard } from "@/components/layout/page-guard";
import { PageHeader } from "@/components/layout/page-header";
import { ErrorState, LoadingState } from "@/components/states/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, describeApiError, unwrap } from "@/lib/api";
import type { components } from "@/lib/api/schema";
import { useCurrentUser } from "@/lib/auth/auth-provider";
import { actionErrorMessage } from "@/features/inbox/errors";
import { cn } from "@/lib/utils";

type ManagedUser = components["schemas"]["ManagedUser"];

const KEY = ["users"] as const;
const card = "rounded-2xl border bg-card p-5";
const pill = "rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground";

const SPECIALTY_LABELS: Record<string, string> = { physician: "Médico(a)", nutritionist: "Nutricionista", nurse: "Enfermeiro(a)", physiotherapist: "Fisioterapeuta" };

/** Profile options offered to the master: the clinical ones map to role doctor + specialty. */
const PROFILES = [
  { value: "agent", label: "Atendente" },
  { value: "manager", label: "Gestor" },
  { value: "doctor:physician", label: "Médico(a)" },
  { value: "doctor:nutritionist", label: "Nutricionista" },
  { value: "doctor:nurse", label: "Enfermeiro(a)" },
  { value: "doctor:physiotherapist", label: "Fisioterapeuta" },
  { value: "patient", label: "Paciente (portal)" },
] as const;

function profileLabel(u: ManagedUser): string {
  if (u.role === "admin") return "Administrador";
  if (u.role === "manager") return "Gestor";
  if (u.role === "agent") return "Atendente";
  if (u.role === "patient") return "Paciente";
  return SPECIALTY_LABELS[u.clinicalSpecialty ?? "physician"] ?? "Médico(a)";
}

function UsersContent() {
  const qc = useQueryClient();
  const me = useCurrentUser();
  const invalidate = () => void qc.invalidateQueries({ queryKey: KEY });
  const users = useQuery({ queryKey: KEY, queryFn: ({ signal }) => unwrap(api.GET("/v1/users", { signal })) });
  const [form, setForm] = useState({ name: "", email: "", profile: "agent", patientContactId: "" });
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);
  const needsPatient = form.profile === "patient";
  const contacts = useQuery({
    queryKey: ["users", "contacts"],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/contacts", { params: { query: { limit: 100 } }, signal })),
    enabled: needsPatient,
  });

  const invite = useMutation({
    mutationFn: () => {
      const [role, specialty] = form.profile.split(":");
      return unwrap(
        api.POST("/v1/users", {
          body: {
            name: form.name.trim(),
            email: form.email.trim(),
            role: role as "agent" | "manager" | "doctor" | "patient",
            ...(role === "doctor" ? { clinicalSpecialty: (specialty ?? "physician") as "physician" | "nutritionist" | "nurse" } : {}),
            ...(role === "patient" ? { patientContactId: form.patientContactId } : {}),
          },
        }),
      );
    },
    onSuccess: (user) => {
      setCreated({ email: user.email, password: user.temporaryPassword ?? "" });
      setForm({ name: "", email: "", profile: "agent", patientContactId: "" });
      invalidate();
      toast.success("Usuário convidado. Entregue a senha temporária; ela aparece só uma vez.");
    },
    onError: (e) => toast.error("Não foi possível convidar", { description: actionErrorMessage(e) }),
  });

  const setActive = useMutation({
    mutationFn: (v: { id: string; active: boolean }) => unwrap(api.PATCH("/v1/users/{id}", { params: { path: { id: v.id } }, body: { active: v.active } })),
    onSuccess: (u) => {
      invalidate();
      toast.success(u.active ? "Usuário reativado." : "Usuário desativado.");
    },
    onError: (e) => toast.error("Não foi possível alterar o usuário", { description: actionErrorMessage(e) }),
  });

  const canSubmit = form.name.trim() !== "" && form.email.trim() !== "" && (!needsPatient || form.patientContactId !== "");
  type Registration = { id: string; name: string; email: string; specialty: "physician" | "nutritionist" | "nurse" | "physiotherapist"; registry: string };
  const registrations = useQuery({
    queryKey: ["users", "registrations"],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/professional-registrations", { params: { query: { status: "pending" } }, signal })),
  });
  const reviewRegistration = useMutation<unknown, Error, { id: string; action: "approve" | "reject" }>({
    mutationFn: (v) =>
      v.action === "approve"
        ? unwrap(api.POST("/v1/professional-registrations/{id}/approve", { params: { path: { id: v.id } } }))
        : unwrap(api.POST("/v1/professional-registrations/{id}/reject", { params: { path: { id: v.id } }, body: {} })),
    onSuccess: (_u, v) => {
      invalidate();
      void qc.invalidateQueries({ queryKey: ["users", "registrations"] });
      toast.success(v.action === "approve" ? "Cadastro liberado: o profissional já pode entrar com o e-mail e a senha do cadastro." : "Cadastro rejeitado.");
    },
    onError: (e) => toast.error("Não foi possível analisar o cadastro", { description: actionErrorMessage(e) }),
  });

  return (
      <div className="space-y-6">
        <PageHeader title="Usuários" description="Pessoas com acesso ao painel e seus perfis. Como administrador master, você vê e gerencia todos os setores: atendimento, gestão, equipe clínica (médicos, nutricionistas e enfermeiros) e pacientes." />

        <section aria-labelledby="registrations-heading" className={card}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 id="registrations-heading" className="font-sans text-[15px] font-semibold">Cadastros de profissionais aguardando liberação</h2>
              <p className="mt-1 text-xs text-muted-foreground">Médicos, nutricionistas, enfermeiros e fisioterapeutas se cadastram pelo link <code>/cadastro-profissional</code> escolhendo a instituição; o gestor libera aqui.</p>
            </div>
          </div>
          {registrations.isPending ? <LoadingState rows={1} /> : registrations.isError ? <ErrorState description={describeApiError(registrations.error)} onRetry={() => void registrations.refetch()} /> : registrations.data.items.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Nenhum cadastro pendente.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {registrations.data.items.map((r: Registration) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm">
                  <span>
                    <strong>{r.name}</strong> · {r.email} · <span className={pill}>{SPECIALTY_LABELS[r.specialty] ?? r.specialty}</span> · registro {r.registry}
                  </span>
                  <span className="flex gap-2">
                    <Button size="sm" onClick={() => reviewRegistration.mutate({ id: r.id, action: "approve" })} disabled={reviewRegistration.isPending}>Liberar cadastro</Button>
                    <Button size="sm" variant="outline" onClick={() => reviewRegistration.mutate({ id: r.id, action: "reject" })} disabled={reviewRegistration.isPending}>Rejeitar</Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="invite-heading" className={card}>
          <h2 id="invite-heading" className="font-sans text-[15px] font-semibold">Convidar usuário</h2>
          <p className="mt-1 text-xs text-muted-foreground">Sem senha definida, geramos uma senha temporária exibida uma única vez; a pessoa troca no primeiro acesso.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5 xl:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="invite-name">Nome</Label>
              <Input id="invite-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-email">E-mail</Label>
              <Input id="invite-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invite-profile">Perfil</Label>
              <select id="invite-profile" className="h-9 w-full rounded-md border bg-card px-2 text-sm" value={form.profile} onChange={(e) => setForm({ ...form, profile: e.target.value })}>
                {PROFILES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>
            {needsPatient ? (
              <div className="space-y-1.5">
                <Label htmlFor="invite-contact">Paciente vinculado</Label>
                <select id="invite-contact" className="h-9 w-full rounded-md border bg-card px-2 text-sm" value={form.patientContactId} onChange={(e) => setForm({ ...form, patientContactId: e.target.value })}>
                  <option value="">Selecione…</option>
                  {contacts.data?.items.map((c) => <option key={c.id} value={c.id}>{c.name ?? c.phoneE164}</option>)}
                </select>
              </div>
            ) : null}
            <div className="flex items-end">
              <Button className="w-full" onClick={() => invite.mutate()} disabled={invite.isPending || !canSubmit}>Convidar</Button>
            </div>
          </div>
          {created ? (
            <p role="status" className="mt-4 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800">
              Usuário <strong>{created.email}</strong> criado. Senha temporária: <code className="font-semibold">{created.password}</code> — anote agora, ela não é exibida de novo.
            </p>
          ) : null}
        </section>

        {users.isPending ? (
          <LoadingState rows={6} />
        ) : users.isError ? (
          <ErrorState description={describeApiError(users.error)} onRetry={() => void users.refetch()} />
        ) : (
          <div className="overflow-x-auto rounded-2xl border bg-card">
            <table className="w-full text-sm">
              <thead className="border-b text-left text-xs text-muted-foreground">
                <tr><th className="p-3">Nome</th><th className="p-3">E-mail</th><th className="p-3">Perfil</th><th className="p-3">Status</th><th className="p-3" /></tr>
              </thead>
              <tbody>
                {users.data.items.map((u) => (
                  <tr key={u.id} className="border-b last:border-0">
                    <td className="p-3 font-medium">{u.name}{u.id === me.id ? <span className="ml-2 text-xs font-normal text-muted-foreground">(você)</span> : null}</td>
                    <td className="p-3 text-muted-foreground">{u.email}</td>
                    <td className="p-3"><span className={pill}>{profileLabel(u)}</span></td>
                    <td className="p-3">
                      <span className={cn("rounded-md px-2 py-0.5 text-xs", u.active ? "bg-emerald-500/10 text-emerald-700" : "bg-muted text-muted-foreground")}>{u.active ? "Ativo" : "Inativo"}</span>
                    </td>
                    <td className="p-3 text-right">
                      {u.id !== me.id ? (
                        <Button size="sm" variant="outline" onClick={() => setActive.mutate({ id: u.id, active: !u.active })} disabled={setActive.isPending}>
                          {u.active ? "Desativar" : "Reativar"}
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
  );
}

/** PageGuard first: the session (and useCurrentUser) only exist after authentication. */
export function UsersPage() {
  return (
    <PageGuard>
      <UsersContent />
    </PageGuard>
  );
}
