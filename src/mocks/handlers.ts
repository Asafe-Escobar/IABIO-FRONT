import { HttpResponse, http } from "msw";

import { decodeAccessToken, isTokenExpired } from "@/lib/auth/jwt";
import type { ErrorResponse, KnowledgeDoc, Message, Opportunity, OpportunityDetail, User } from "@/lib/api/types";
import type { paths } from "@/lib/api/schema";
import { env } from "@/lib/env";

import { createAgentHandlers } from "./agent-handlers";
import { createClinicalHandlers } from "./clinical";
import { createUserHandlers } from "./users";
import { createAiChatHandlers } from "./ai-chat";
import { mockDb, mockId, mockStats, openOpportunityOf } from "./db";
import { MOCK_PASSWORD, createMockToken, mockUsers, sessionUser } from "./fixtures";

type ConversationPage = paths["/v1/conversations"]["get"]["responses"][200]["content"]["application/json"];
type MessagePage = paths["/v1/conversations/{id}/messages"]["get"]["responses"][200]["content"]["application/json"];
type StatusBody = paths["/v1/conversations/{id}/status"]["patch"]["requestBody"]["content"]["application/json"];
type SendBody = paths["/v1/conversations/{id}/messages"]["post"]["requestBody"]["content"]["application/json"];

type OpportunityPage = paths["/v1/opportunities"]["get"]["responses"][200]["content"]["application/json"];

type HealthResponse = paths["/health"]["get"]["responses"][200]["content"]["application/json"];
type PresenceBody = paths["/v1/auth/me/presence"]["put"]["requestBody"]["content"]["application/json"];

let requestCounter = 0;

export function errorBody(code: ErrorResponse["error"]["code"], message: string): ErrorResponse {
  requestCounter += 1;
  return { error: { code, message, requestId: `mock-${requestCounter}` } };
}

/** Resolves the mock user from the Authorization header, or null when missing/invalid/expired. */
function authenticate(request: Request): User | null {
  const header = request.headers.get("Authorization");
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;
  if (!token || isTokenExpired(token)) return null;
  const claims = decodeAccessToken(token);
  return mockUsers.find((user) => user.id === claims?.sub && user.active) ?? null;
}

const notFound = (what: string) => HttpResponse.json(errorBody("NOT_FOUND", `${what} não encontrado(a)`), { status: 404 });

function attributionOf(contactId: string) {
  const opportunity = openOpportunityOf(contactId) ?? mockDb.opportunities.find((item) => item.contactId === contactId);
  return opportunity ? mockDb.attributions.find((item) => item.opportunityId === opportunity.id) : undefined;
}

function opportunityListItem(opportunity: Opportunity): OpportunityPage["items"][number] {
  const contact = mockDb.contacts.find((item) => item.id === opportunity.contactId)!;
  const attribution = mockDb.attributions.find((item) => item.opportunityId === opportunity.id);
  const owner = mockUsers.find((user) => user.id === opportunity.ownerUserId);
  const conversation = mockDb.conversations.find((item) => item.contactId === contact.id);
  return {
    ...opportunity,
    contact: { id: contact.id, name: contact.name, phoneE164: contact.phoneE164 },
    owner: owner ? { id: owner.id, name: owner.name } : null,
    attribution: attribution
      ? { source: attribution.source, campaign: attribution.utmCampaign, adHeadline: attribution.headline }
      : null,
    summary: conversation?.summary ?? null,
  };
}

function intParam(value: string | null, fallback: number): number {
  const parsed = value === null ? Number.NaN : Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Same rule as the API: an agent may not act on a lead owned by another attendant. */
function mayAct(user: User, contactId: string): boolean {
  const opportunity = openOpportunityOf(contactId);
  if (user.role !== "agent" || !opportunity) return true;
  return opportunity.ownerType !== "human" || !opportunity.ownerUserId || opportunity.ownerUserId === user.id;
}

const unauthorized = () =>
  HttpResponse.json(errorBody("UNAUTHORIZED", "Token ausente, inválido ou expirado"), { status: 401 });

/** Builds the handlers for a given API base URL (the app uses NEXT_PUBLIC_API_URL). */
export function createHandlers(baseUrl: string = env.apiUrl) {
  const url = (path: string) => `${baseUrl.replace(/\/+$/, "")}${path}`;

  return [
    http.get(url("/health"), () =>
      HttpResponse.json<HealthResponse>({ status: "ok", uptimeSeconds: 42, checks: { db: "ok", redis: "ok" } }),
    ),

    http.post(url("/v1/auth/login"), async ({ request }) => {
      const body = (await request.json()) as { email?: string; password?: string };
      const user = mockUsers.find((candidate) => candidate.email === body.email?.toLowerCase());
      if (!user || !user.active || body.password !== MOCK_PASSWORD) {
        return HttpResponse.json(errorBody("UNAUTHORIZED", "Credenciais inválidas"), { status: 401 });
      }
      return HttpResponse.json({
        accessToken: createMockToken(user),
        tokenType: "Bearer",
        user: sessionUser({ ...user, lastLoginAt: new Date().toISOString() }),
      });
    }),

    http.get(url("/v1/auth/me"), ({ request }) => {
      const user = authenticate(request);
      return user ? HttpResponse.json(sessionUser(user)) : unauthorized();
    }),

    http.put(url("/v1/auth/me/presence"), async ({ request }) => {
      const user = authenticate(request);
      if (!user) return unauthorized();
      const body = (await request.json()) as PresenceBody;
      return HttpResponse.json({ ...sessionUser(user), online: body.online });
    }),

    http.get(url("/v1/conversations"), ({ request }) => {
      if (!authenticate(request)) return unauthorized();
      const search = new URL(request.url).searchParams;
      const limit = Math.min(intParam(search.get("limit"), 50), 100);
      const offset = intParam(search.get("offset"), 0);
      const status = search.get("status");
      const contactId = search.get("contactId");
      const q = search.get("q")?.toLowerCase();
      const view = search.get("view");
      const user = authenticate(request)!;
      const items = mockDb.conversations
        .filter((conversation) => (!status || conversation.status === status) && (!contactId || conversation.contactId === contactId))
        .filter((conversation) => view !== "waiting" || mockDb.waiting.has(conversation.id))
        .filter((conversation) => view !== "mine" || openOpportunityOf(conversation.contactId)?.ownerUserId === user.id)
        .map((conversation) => {
          const contact = mockDb.contacts.find((item) => item.id === conversation.contactId)!;
          const last = mockDb.messages
            .filter((message) => message.conversationId === conversation.id)
            .sort((x, y) => Date.parse(y.createdAt) - Date.parse(x.createdAt))[0];
          return {
            ...conversation,
            contact: { id: contact.id, name: contact.name, phoneE164: contact.phoneE164, optedOut: contact.optedOut },
            source: attributionOf(contact.id)?.source ?? null,
            waitingHuman: mockDb.waiting.has(conversation.id),
            lastMessage: last
              ? {
                  id: last.id,
                  text: last.text,
                  type: last.type,
                  direction: last.direction,
                  author: last.author,
                  deliveryStatus: last.deliveryStatus,
                  createdAt: last.createdAt,
                }
              : null,
          };
        })
        .filter(
          (item) =>
            !q ||
            item.contact.name?.toLowerCase().includes(q) ||
            item.contact.phoneE164.replace(/\D/g, "").includes(q.replace(/\D/g, "") || "\u0000"),
        );
      const activity = (item: (typeof items)[number]) => Date.parse(item.lastMessage?.createdAt ?? item.createdAt);
      const all = items.sort((x, y) => activity(y) - activity(x));
      return HttpResponse.json<ConversationPage>({
        items: all.slice(offset, offset + limit),
        total: all.length,
      });
    }),

    http.get(url("/v1/conversations/counts"), ({ request }) => {
      const user = authenticate(request);
      if (!user) return unauthorized();
      const open = mockDb.conversations;
      return HttpResponse.json({
        all: open.length,
        ai: open.filter((item) => item.status === "ai").length,
        waiting: mockDb.waiting.size,
        mine: open.filter((item) => openOpportunityOf(item.contactId)?.ownerUserId === user.id).length,
      });
    }),

    http.get(url("/v1/conversations/:id"), ({ request, params }) => {
      if (!authenticate(request)) return unauthorized();
      const conversation = mockDb.conversations.find((item) => item.id === params.id);
      return conversation ? HttpResponse.json(conversation) : notFound("Conversa");
    }),

    http.patch(url("/v1/conversations/:id/status"), async ({ request, params }) => {
      const user = authenticate(request);
      if (!user) return unauthorized();
      const conversation = mockDb.conversations.find((item) => item.id === params.id);
      if (!conversation) return notFound("Conversa");
      if (!mayAct(user, conversation.contactId)) {
        return HttpResponse.json(errorBody("FORBIDDEN", "Conversa atendida por outro atendente"), { status: 403 });
      }
      const body = (await request.json()) as StatusBody;
      conversation.status = body.status;
      conversation.updatedAt = new Date().toISOString();
      const opportunity = openOpportunityOf(conversation.contactId);
      if (body.status === "human" && opportunity) {
        opportunity.ownerType = "human";
        opportunity.ownerUserId = user.id;
        opportunity.updatedAt = conversation.updatedAt;
      }
      return HttpResponse.json(conversation);
    }),

    http.get(url("/v1/conversations/:id/messages"), ({ request, params }) => {
      if (!authenticate(request)) return unauthorized();
      if (!mockDb.conversations.some((item) => item.id === params.id)) return notFound("Conversa");
      const search = new URL(request.url).searchParams;
      const limit = Math.min(intParam(search.get("limit"), 50), 100);
      const before = search.get("before");
      const items = mockDb.messages
        .filter((message) => message.conversationId === params.id)
        .filter((message) => !before || Date.parse(message.createdAt) < Date.parse(before))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .slice(0, limit)
        .reverse();
      return HttpResponse.json<MessagePage>({ items });
    }),

    http.post(url("/v1/conversations/:id/messages"), async ({ request, params }) => {
      const user = authenticate(request);
      if (!user) return unauthorized();
      const conversation = mockDb.conversations.find((item) => item.id === params.id);
      if (!conversation) return notFound("Conversa");
      const contact = mockDb.contacts.find((item) => item.id === conversation.contactId);
      if (conversation.status !== "human") {
        return HttpResponse.json(
          errorBody("CONFLICT", 'Assuma a conversa antes de responder (status precisa ser "human")'),
          { status: 409 },
        );
      }
      if (!mayAct(user, conversation.contactId)) {
        return HttpResponse.json(errorBody("FORBIDDEN", "Conversa atendida por outro atendente"), { status: 403 });
      }
      if (contact?.optedOut) {
        return HttpResponse.json(errorBody("UNPROCESSABLE", "Contato pediu para não receber mensagens (opt-out)"), {
          status: 422,
        });
      }
      const body = (await request.json()) as SendBody;
      const text = body.text.trim();
      if (!text || text.length > 4096) {
        return HttpResponse.json(errorBody("VALIDATION_ERROR", "Texto inválido"), { status: 400 });
      }
      const message: Message = {
        id: mockId(),
        conversationId: conversation.id,
        direction: "outbound",
        author: "human",
        authorUserId: user.id,
        type: "text",
        text,
        mediaUrl: null,
        transcription: null,
        deliveryStatus: "queued",
        waMessageId: null,
        createdAt: new Date().toISOString(),
      };
      mockDb.messages.push(message);
      conversation.lastOutboundAt = message.createdAt;
      return HttpResponse.json(message, { status: 202 });
    }),

    http.get(url("/v1/opportunities"), ({ request }) => {
      if (!authenticate(request)) return unauthorized();
      const search = new URL(request.url).searchParams;
      const limit = Math.min(intParam(search.get("limit"), 50), 100);
      const offset = intParam(search.get("offset"), 0);
      const filters = ["stage", "contactId", "ownerUserId", "ownerType"] as const;
      const all = mockDb.opportunities
        .filter((item) => filters.every((key) => !search.get(key) || item[key] === search.get(key)))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      return HttpResponse.json<OpportunityPage>({
        items: all.slice(offset, offset + limit).map(opportunityListItem),
        total: all.length,
      });
    }),

    http.get(url("/v1/opportunities/stats"), ({ request }) =>
      authenticate(request) ? HttpResponse.json(mockStats()) : unauthorized(),
    ),

    http.get(url("/v1/opportunities/:id"), ({ request, params }) => {
      if (!authenticate(request)) return unauthorized();
      const opportunity = mockDb.opportunities.find((item) => item.id === params.id);
      if (!opportunity) return notFound("Oportunidade");
      return HttpResponse.json<OpportunityDetail>({
        ...opportunity,
        contact: mockDb.contacts.find((item) => item.id === opportunity.contactId)!,
        attribution: mockDb.attributions.find((item) => item.opportunityId === opportunity.id) ?? null,
        touches: [],
        qualifications: mockDb.qualifications.filter((item) => item.opportunityId === opportunity.id),
      });
    }),

    http.patch(url("/v1/opportunities/:id/stage"), async ({ request, params }) => {
      const user = authenticate(request);
      if (!user) return unauthorized();
      const opportunity = mockDb.opportunities.find((item) => item.id === params.id);
      if (!opportunity) return notFound("Oportunidade");
      const body = (await request.json()) as { stage: Opportunity["stage"]; reason?: string };
      if ((body.stage === "LOST" || body.stage === "DISQUALIFIED") && !body.reason?.trim()) {
        return HttpResponse.json(errorBody("VALIDATION_ERROR", `A etapa ${body.stage} exige um motivo`), { status: 400 });
      }
      const terminal = ["WON", "LOST", "DISQUALIFIED"].includes(opportunity.stage);
      if (terminal && opportunity.stage !== body.stage && user.role === "agent") {
        return HttpResponse.json(errorBody("FORBIDDEN", `Oportunidade em ${opportunity.stage}: só gestor ou admin pode reabrir`), {
          status: 403,
        });
      }
      Object.assign(opportunity, {
        stage: body.stage,
        lostReason: body.reason ?? null,
        stageChangedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      return HttpResponse.json(opportunity);
    }),

    http.get(url("/v1/contacts/:id"), ({ request, params }) => {
      if (!authenticate(request)) return unauthorized();
      const contact = mockDb.contacts.find((item) => item.id === params.id);
      return contact ? HttpResponse.json(contact) : notFound("Contato");
    }),

    http.get(url("/v1/handoffs"), ({ request }) => {
      const user = authenticate(request);
      if (!user) return unauthorized();
      const scope = new URL(request.url).searchParams.get("scope") ?? "pending";
      const items = mockDb.handoffs.filter((handoff) =>
        scope === "pending" ? !handoff.acceptedAt : scope === "mine" ? handoff.assignedUserId === user.id : scope === "accepted" ? Boolean(handoff.acceptedAt) : true,
      );
      return HttpResponse.json({ items, total: items.length });
    }),

    http.post(url("/v1/handoffs/:id/accept"), ({ request, params }) => {
      const user = authenticate(request);
      if (!user) return unauthorized();
      const handoff = mockDb.handoffs.find((item) => item.id === params.id);
      if (!handoff) return notFound("Handoff");
      if (handoff.acceptedAt && handoff.assignedUserId !== user.id) {
        return HttpResponse.json(errorBody("CONFLICT", "Handoff já aceito por outro atendente"), { status: 409 });
      }
      const now = new Date().toISOString();
      Object.assign(handoff, { assignedUserId: user.id, assignedAt: now, acceptedAt: now });
      const opportunity = mockDb.opportunities.find((item) => item.id === handoff.opportunityId);
      if (opportunity) Object.assign(opportunity, { ownerType: "human", ownerUserId: user.id, stage: "WITH_HUMAN", updatedAt: now });
      const conversation = mockDb.conversations.find((item) => item.id === handoff.conversationId);
      if (conversation) Object.assign(conversation, { status: "human", updatedAt: now });
      if (handoff.conversationId) mockDb.waiting.delete(handoff.conversationId);
      return HttpResponse.json(handoff);
    }),

    http.post(url("/v1/conversations/:id/handoff"), ({ request, params }) => {
      if (!authenticate(request)) return unauthorized();
      const conversation = mockDb.conversations.find((item) => item.id === params.id);
      if (!conversation) return notFound("Conversa");
      const existing = mockDb.handoffs.find((item) => item.conversationId === conversation.id && !item.acceptedAt);
      if (existing) return HttpResponse.json({ handoff: existing, created: false });
      const opportunity = openOpportunityOf(conversation.contactId);
      if (!opportunity) return HttpResponse.json(errorBody("CONFLICT", "Contato sem oportunidade aberta"), { status: 409 });
      const handoff = {
        id: mockId(),
        opportunityId: opportunity.id,
        conversationId: conversation.id,
        reason: "manual_takeover" as const,
        summary: conversation.summary ?? "",
        assignedUserId: null,
        assignedAt: null,
        acceptedAt: null,
        createdAt: new Date().toISOString(),
      };
      mockDb.handoffs.push(handoff);
      mockDb.waiting.add(conversation.id);
      return HttpResponse.json({ handoff, created: true });
    }),

    http.post(url("/v1/conversations/:id/suggestion"), ({ request, params }) => {
      if (!authenticate(request)) return unauthorized();
      const conversation = mockDb.conversations.find((item) => item.id === params.id);
      if (!conversation) return notFound("Conversa");
      const contact = mockDb.contacts.find((item) => item.id === conversation.contactId);
      const first = contact?.name?.split(" ")[0];
      return HttpResponse.json({
        suggestion: `Oi${first ? `, ${first}` : ""}! Posso te ajudar com isso agora. Qual o melhor horário para conversarmos?`,
        status: "replied" as const,
      });
    }),

    http.get(url("/v1/knowledge-docs"), ({ request }) => {
      if (!authenticate(request)) return unauthorized();
      const q = new URL(request.url).searchParams.get("q")?.toLowerCase();
      const items = mockDb.knowledgeDocs.filter(
        (doc) => !q || doc.title.toLowerCase().includes(q) || doc.content.toLowerCase().includes(q),
      );
      return HttpResponse.json({ items, total: items.length });
    }),

    http.post(url("/v1/knowledge-docs"), async ({ request }) => {
      const user = authenticate(request);
      if (!user) return unauthorized();
      if (user.role === "agent") return HttpResponse.json(errorBody("FORBIDDEN", "Sem permissão"), { status: 403 });
      const body = (await request.json()) as Pick<KnowledgeDoc, "title" | "content"> & Partial<KnowledgeDoc>;
      const now = new Date().toISOString();
      const doc: KnowledgeDoc = {
        id: mockId(),
        title: body.title,
        content: body.content,
        sourceUrl: body.sourceUrl ?? null,
        active: body.active ?? true,
        createdAt: now,
        updatedAt: now,
      };
      mockDb.knowledgeDocs.unshift(doc);
      return HttpResponse.json(doc, { status: 201 });
    }),

    http.patch(url("/v1/knowledge-docs/:id"), async ({ request, params }) => {
      const user = authenticate(request);
      if (!user) return unauthorized();
      if (user.role === "agent") return HttpResponse.json(errorBody("FORBIDDEN", "Sem permissão"), { status: 403 });
      const doc = mockDb.knowledgeDocs.find((item) => item.id === params.id);
      if (!doc) return notFound("Documento");
      Object.assign(doc, (await request.json()) as Partial<KnowledgeDoc>, { updatedAt: new Date().toISOString() });
      return HttpResponse.json(doc);
    }),

    http.delete(url("/v1/knowledge-docs/:id"), ({ request, params }) => {
      const user = authenticate(request);
      if (!user) return unauthorized();
      if (user.role === "agent") return HttpResponse.json(errorBody("FORBIDDEN", "Sem permissão"), { status: 403 });
      mockDb.knowledgeDocs = mockDb.knowledgeDocs.filter((item) => item.id !== params.id);
      return new HttpResponse(null, { status: 204 });
    }),
    ...createAgentHandlers({ url, authenticate, errorBody }),
    ...createClinicalHandlers({ url, authenticate, errorBody }),
    ...createUserHandlers({ url, authenticate, errorBody }),
    ...createAiChatHandlers({ url, authenticate, errorBody }),
  ];
}

export const handlers = createHandlers();
