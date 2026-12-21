/** Mock of the manager chat with the clinic database (persisted in module state during the test). */
import { HttpResponse, http } from "msw";

import type { ErrorResponse, User } from "@/lib/api/types";

interface Helpers {
  url: (path: string) => string;
  authenticate: (request: Request) => User | null;
  errorBody: (code: ErrorResponse["error"]["code"], message: string) => ErrorResponse;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

let messages: ChatMessage[] = [];
export function resetAiChatDb(): void {
  messages = [];
}

export function createAiChatHandlers({ url, authenticate, errorBody }: Helpers) {
  const guard = (request: Request) => {
    const user = authenticate(request);
    if (!user) return { error: HttpResponse.json(errorBody("UNAUTHORIZED", "Token ausente, inválido ou expirado"), { status: 401 }) };
    if (user.role !== "admin" && user.role !== "manager") return { error: HttpResponse.json(errorBody("FORBIDDEN", "Sem permissão"), { status: 403 }) };
    return { user };
  };
  return [
    http.get(url("/v1/ai/chat/history"), ({ request }) => {
      const g = guard(request);
      return g.error ?? HttpResponse.json({ items: messages });
    }),
    http.post(url("/v1/ai/chat"), async ({ request }) => {
      const g = guard(request);
      if (g.error) return g.error;
      const body = (await request.json()) as { message: string };
      const now = new Date().toISOString();
      messages.push({ id: crypto.randomUUID(), role: "user", content: body.message, createdAt: now });
      const answer = "Com base nos dados da clínica: 3 profissionais clínicos ativos (1 médico, 1 nutricionista, 1 enfermeiro), 3 pacientes cadastrados e 2 consultas futuras.";
      const reply = { id: crypto.randomUUID(), answer, sources: ["equipe ativa", "consultas"], followUps: ["Quantas consultas esta semana?", "Qual o total de pagamentos?"], model: "mock-data-chat", createdAt: new Date().toISOString() };
      messages.push({ id: reply.id, role: "assistant", content: answer, createdAt: reply.createdAt });
      return HttpResponse.json(reply);
    }),
  ];
}
