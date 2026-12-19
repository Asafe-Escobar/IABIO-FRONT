import { z } from "zod";

/** Mirrors the API limits of POST/PATCH /v1/knowledge-docs. */
export const knowledgeDocSchema = z.object({
  title: z.string().trim().min(1, "Informe um título.").max(200, "Use até 200 caracteres."),
  content: z.string().trim().min(1, "Escreva o conteúdo.").max(200_000, "Conteúdo longo demais."),
  sourceUrl: z
    .string()
    .trim()
    .max(2000)
    .refine((value) => value === "" || /^https?:\/\/\S+$/.test(value), "Informe um link começando com http:// ou https://."),
  active: z.boolean(),
});

export type KnowledgeDocValues = z.infer<typeof knowledgeDocSchema>;

export function toKnowledgeBody(values: KnowledgeDocValues) {
  return { ...values, sourceUrl: values.sourceUrl || null };
}
