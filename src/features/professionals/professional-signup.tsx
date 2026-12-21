"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, unwrap } from "@/lib/api";
import { actionErrorMessage } from "@/features/inbox/errors";

const SPECIALTIES = [
  { value: "physician", label: "Médico(a)" },
  { value: "nutritionist", label: "Nutricionista" },
  { value: "nurse", label: "Enfermeiro(a)" },
  { value: "physiotherapist", label: "Fisioterapeuta" },
] as const;

/** Public signup of a clinic professional: stays pending until the manager releases it. */
export function ProfessionalSignup() {
  const institutions = useQuery({
    queryKey: ["public", "institutions"],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/public/institutions", { signal })),
  });
  const [form, setForm] = useState({ tenantId: "", name: "", email: "", password: "", specialty: "physician", registry: "" });
  const [done, setDone] = useState(false);
  const submit = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/v1/public/professional-registration", {
          body: {
            tenantId: form.tenantId,
            name: form.name.trim(),
            email: form.email.trim(),
            password: form.password,
            specialty: form.specialty as "physician" | "nutritionist" | "nurse" | "physiotherapist",
            registry: form.registry.trim(),
          },
        }),
      ),
    onSuccess: () => setDone(true),
    onError: (e) => toast.error("Não foi possível enviar o cadastro", { description: actionErrorMessage(e) }),
  });
  const ready = form.tenantId !== "" && form.name.trim() !== "" && form.email.trim() !== "" && form.password !== "" && form.registry.trim() !== "";

  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      <section className="w-full max-w-lg rounded-2xl border bg-card p-6 shadow-sm">
        <h1 className="font-heading text-2xl font-semibold">Cadastro de profissional</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Médicos, nutricionistas, enfermeiros e fisioterapeutas se cadastram na sua clínica. O gestor libera o acesso e depois você entra com o e-mail e a senha definidos aqui.
        </p>

        {done ? (
          <div role="status" className="mt-6 rounded-xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800">
            Cadastro enviado! Aguarde a liberação do gestor da clínica. Assim que for liberado, entre com o seu e-mail e a senha cadastrados.
            <div className="mt-3">
              <Button asChild size="sm" variant="outline">
                <Link href="/login">Ir para o login</Link>
              </Button>
            </div>
          </div>
        ) : (
          <form
            className="mt-6 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (ready) submit.mutate();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="signup-institution">Instituição (clínica)</Label>
              <select
                id="signup-institution"
                className="h-9 w-full rounded-md border bg-card px-2 text-sm"
                value={form.tenantId}
                onChange={(e) => setForm({ ...form, tenantId: e.target.value })}
              >
                <option value="">{institutions.isPending ? "Carregando…" : "Selecione a clínica"}</option>
                {institutions.data?.items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="signup-name">Nome completo</Label>
              <Input id="signup-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="signup-email">E-mail</Label>
              <Input id="signup-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="signup-specialty">Especialidade</Label>
                <select
                  id="signup-specialty"
                  className="h-9 w-full rounded-md border bg-card px-2 text-sm"
                  value={form.specialty}
                  onChange={(e) => setForm({ ...form, specialty: e.target.value })}
                >
                  {SPECIALTIES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="signup-registry">Registro profissional</Label>
                <Input id="signup-registry" placeholder="CRM, CRN, COREN, CREFITO…" value={form.registry} onChange={(e) => setForm({ ...form, registry: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="signup-password">Senha</Label>
              <Input id="signup-password" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <p className="text-xs text-muted-foreground">Mínimo de 12 caracteres, com letras maiúsculas, minúsculas, número e símbolo.</p>
            </div>
            <Button type="submit" className="w-full" disabled={submit.isPending || !ready}>
              {submit.isPending ? "Enviando…" : "Enviar cadastro"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Já tem acesso?{" "}
              <Link href="/login" className="underline">
                Entrar
              </Link>
            </p>
          </form>
        )}
      </section>
    </main>
  );
}
