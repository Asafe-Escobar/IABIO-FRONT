import { z } from "zod";

/** Same rule as the API (POST /v1/auth/password): the API stays the authority. */
export function passwordProblems(password: string, email: string): string[] {
  const problems: string[] = [];
  if (password.length < 12) problems.push("ter pelo menos 12 caracteres");
  if (password.length > 256) problems.push("ter no máximo 256 caracteres");
  if (!/[a-z]/.test(password)) problems.push("ter uma letra minúscula");
  if (!/[A-Z]/.test(password)) problems.push("ter uma letra maiúscula");
  if (!/\d/.test(password)) problems.push("ter um número");
  if (!/[^A-Za-z0-9]/.test(password)) problems.push("ter um símbolo");
  const local = email.split("@")[0]?.toLowerCase() ?? "";
  if (local.length >= 3 && password.toLowerCase().includes(local)) problems.push("não conter a parte do e-mail antes do @");
  return problems;
}

export function changePasswordSchema(email: string) {
  return z
    .object({
      currentPassword: z.string().min(1, "Informe a senha atual."),
      newPassword: z.string(),
      confirm: z.string(),
    })
    .superRefine((values, ctx) => {
      const problems = passwordProblems(values.newPassword, email);
      if (problems.length) ctx.addIssue({ code: "custom", path: ["newPassword"], message: `A senha precisa ${problems.join(", ")}.` });
      else if (values.newPassword === values.currentPassword) {
        ctx.addIssue({ code: "custom", path: ["newPassword"], message: "Use uma senha diferente da atual." });
      }
      if (values.confirm !== values.newPassword) ctx.addIssue({ code: "custom", path: ["confirm"], message: "As senhas não conferem." });
    });
}
export type ChangePasswordValues = z.infer<ReturnType<typeof changePasswordSchema>>;
