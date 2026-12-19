/**
 * In-memory data for the mocked API (dev:mock and tests). Shapes come from the generated OpenAPI
 * types; timestamps are relative to "now" so the inbox looks alive. Call resetMockDb() between tests.
 */
import type { Contact, Conversation, Message, Opportunity } from "@/lib/api/types";

import { MOCK_TENANT_ID, mockUsers } from "./fixtures";

export interface MockDb {
  contacts: Contact[];
  conversations: Conversation[];
  messages: Message[];
  opportunities: Opportunity[];
}

const INSTANCE_ID = "9a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d";
const agentId = mockUsers.find((user) => user.role === "agent")!.id;

let counter = 0;
export function mockId(): string {
  counter += 1;
  const hex = counter.toString(16).padStart(12, "0");
  return `00000000-0000-4000-8000-${hex}`;
}

const minutesAgo = (now: number, minutes: number) => new Date(now - minutes * 60_000).toISOString();

interface Seed {
  name: string | null;
  phone: string;
  status: Conversation["status"];
  summary: string | null;
  owner?: string;
  stage: Opportunity["stage"];
  score: number;
  optedOut?: boolean;
  messages: Array<[minutesAgo: number, author: Message["author"], text: string, extra?: Partial<Message>]>;
}

const SEEDS: Seed[] = [
  {
    name: "Mariana Costa",
    stage: "AI_ENGAGED",
    score: 72,
    phone: "+5511987654321",
    status: "ai",
    summary:
      "Quer agendar avaliação para clareamento. Orçamento até R$ 1.500, prefere sábado de manhã. Decide sozinha. Score 72.",
    messages: [
      [95, "lead", "Oi! Vi o anúncio do clareamento, ainda tem a promoção?"],
      [94, "ai", "Oi, Mariana! Tem sim. Posso te fazer duas perguntas rápidas para indicar o melhor horário?", { deliveryStatus: "read" }],
      [90, "lead", "Pode sim"],
      [89, "ai", "Você prefere dias de semana ou sábado?", { deliveryStatus: "read" }],
      [12, "lead", "Sábado de manhã seria ótimo"],
      [11, "ai", "Perfeito! Vou verificar a agenda e já te retorno.", { deliveryStatus: "delivered" }],
    ],
  },
  {
    name: "Rafael Lima",
    stage: "WITH_HUMAN",
    score: 85,
    phone: "+5521998765432",
    status: "human",
    owner: agentId,
    summary: "Pediu para falar com uma pessoa sobre parcelamento em 12x. Lead qualificado (score 85).",
    messages: [
      [300, "lead", "Bom dia, vocês parcelam em 12x?"],
      [299, "ai", "Bom dia, Rafael! Vou chamar uma pessoa da equipe para falar sobre condições de pagamento.", { deliveryStatus: "read" }],
      [40, "human", "Oi Rafael, aqui é a Bruna. Parcelamos sim, em até 12x no cartão.", { deliveryStatus: "read", authorUserId: agentId }],
      [5, "lead", "", { type: "audio", transcription: "Legal, então quero fechar. Qual o próximo passo?" }],
    ],
  },
  {
    name: null,
    stage: "NEW",
    score: 10,
    phone: "+5531991234567",
    status: "ai",
    summary: null,
    messages: [[3, "lead", "Quanto custa?"]],
  },
  {
    name: "Carla Souza",
    stage: "WITH_HUMAN",
    score: 40,
    phone: "+5541988887777",
    status: "human",
    owner: mockUsers.find((user) => user.role === "manager")!.id,
    summary: "Reclamação sobre atraso no atendimento. Encaminhada ao gestor.",
    messages: [
      [600, "lead", "Estou esperando retorno há dois dias."],
      [598, "human", "Carla, peço desculpas. Vou resolver agora.", { deliveryStatus: "failed", authorUserId: mockUsers[1]!.id }],
    ],
  },
  {
    name: "João Pereira",
    stage: "WON",
    score: 95,
    phone: "+5511970001111",
    status: "closed",
    summary: "Fechou pacote de 3 sessões. Venda registrada.",
    messages: [
      [3000, "lead", "Fechado então!"],
      [2990, "human", "Obrigada, João! Até sábado.", { deliveryStatus: "read", authorUserId: agentId }],
    ],
  },
  {
    name: "Beatriz Alves",
    stage: "NURTURE",
    score: 5,
    phone: "+5585999990000",
    status: "ai",
    optedOut: true,
    summary: "Pediu para não receber mais mensagens.",
    messages: [
      [1500, "lead", "Por favor, não me mandem mais mensagens."],
    ],
  },
];

export function createMockDb(now: number = Date.now()): MockDb {
  const db: MockDb = { contacts: [], conversations: [], messages: [], opportunities: [] };
  for (const seed of SEEDS) {
    const createdAt = minutesAgo(now, Math.max(...seed.messages.map(([ago]) => ago)) + 1);
    const contact: Contact = {
      id: mockId(),
      name: seed.name,
      phoneE164: seed.phone,
      email: null,
      city: null,
      tags: [],
      consentContact: !seed.optedOut,
      consentSource: "inbound_message",
      legalBasis: null,
      optedOut: Boolean(seed.optedOut),
      optedOutAt: seed.optedOut ? minutesAgo(now, 1500) : null,
      createdAt,
      updatedAt: createdAt,
    };
    const conversationId = mockId();
    const messages: Message[] = seed.messages.map(([ago, author, text, extra]) => ({
      id: mockId(),
      conversationId,
      direction: author === "lead" ? "inbound" : "outbound",
      author,
      authorUserId: null,
      type: "text",
      text: text || null,
      mediaUrl: null,
      transcription: null,
      deliveryStatus: author === "lead" ? "received" : "sent",
      waMessageId: null,
      createdAt: minutesAgo(now, ago),
      ...extra,
    }));
    const inbound = messages.filter((message) => message.direction === "inbound").at(-1);
    const outbound = messages.filter((message) => message.direction === "outbound").at(-1);
    db.contacts.push(contact);
    db.conversations.push({
      id: conversationId,
      contactId: contact.id,
      instanceId: INSTANCE_ID,
      status: seed.status,
      lastInboundAt: inbound?.createdAt ?? null,
      lastOutboundAt: outbound?.createdAt ?? null,
      summary: seed.summary,
      aiTurnCount: messages.filter((message) => message.author === "ai").length,
      createdAt,
      updatedAt: createdAt,
    });
    db.opportunities.push({
      id: mockId(),
      contactId: contact.id,
      stage: seed.stage,
      score: seed.score,
      estimatedValue: null,
      ownerType: seed.owner ? "human" : "ai",
      ownerUserId: seed.owner ?? null,
      lostReason: null,
      stageChangedAt: createdAt,
      createdAt,
      updatedAt: createdAt,
    });
    db.messages.push(...messages);
  }
  return db;
}

export let mockDb: MockDb = createMockDb();

export function resetMockDb(now?: number): MockDb {
  counter = 0;
  mockDb = createMockDb(now);
  return mockDb;
}

const TERMINAL = new Set<Opportunity["stage"]>(["WON", "LOST", "DISQUALIFIED"]);

/** Same rule as the API: newest opportunity of the contact that is not WON/LOST/DISQUALIFIED. */
export function openOpportunityOf(contactId: string): Opportunity | undefined {
  return mockDb.opportunities
    .filter((item) => item.contactId === contactId && !TERMINAL.has(item.stage))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
}

export { MOCK_TENANT_ID };
