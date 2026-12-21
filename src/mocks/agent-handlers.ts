import { HttpResponse, http } from "msw";

import type { components } from "@/lib/api/schema";
import type { ErrorResponse, User } from "@/lib/api/types";

import { MOCK_FORM } from "./agent-db";
import { mockReportOverview } from "./reports";
import { mockDb, mockId } from "./db";

type S = components["schemas"];

interface Helpers {
  url: (path: string) => string;
  authenticate: (request: Request) => User | null;
  errorBody: (code: ErrorResponse["error"]["code"], message: string) => ErrorResponse;
}

/** Mock routes of the agent screen, brain form, connectors and MCP (same roles as the API). */
export function createAgentHandlers({ url, authenticate, errorBody }: Helpers) {
  const state = () => mockDb.agent;
  const deny = (request: Request, roles: User["role"][]) => {
    const user = authenticate(request);
    if (!user) return HttpResponse.json(errorBody("UNAUTHORIZED", "Token ausente, inválido ou expirado"), { status: 401 });
    if (!roles.includes(user.role)) return HttpResponse.json(errorBody("FORBIDDEN", "Sem permissão"), { status: 403 });
    return null;
  };
  const MANAGERS: User["role"][] = ["admin", "manager"];
  const ADMIN: User["role"][] = ["admin"];
  const active = () => state().profiles.find((item) => item.isActive)!;
  const nextVersion = () => Math.max(...state().profiles.map((item) => item.version)) + 1;
  const newProfile = (profile: S["AgentProfileInput"], isActive: boolean): S["AgentProfileVersion"] => {
    const now = new Date().toISOString();
    return {
      version: nextVersion(),
      isActive,
      note: null,
      createdBy: null,
      createdAt: now,
      activatedAt: isActive ? now : null,
      profile: { ...active().profile, ...profile } as S["AgentProfile"],
    };
  };
  const aiSettings = (): S["AiSettings"] => {
    const submitted = state().submissions.length > 0;
    return { ...state().settings, onboardingSubmitted: submitted, canEnable: submitted || state().settings.enabled };
  };
  const answersOf = () => (state().draft ?? state().submissions.at(-1))?.answers ?? {};
  const missing = (answers: Record<string, Record<string, unknown>>) =>
    MOCK_FORM.sections.flatMap((section) =>
      section.fields
        .filter((field) => {
          const value = answers[section.key]?.[field.key];
          return field.required &&
            (value === undefined ||
              value === null ||
              value === "" ||
              (Array.isArray(value) && value.length < Math.max(1, field.minItems ?? 1)));
        })
        .map((field) => `${section.key}.${field.key}`),
    );
  const server = (id: unknown) => state().mcpServers.find((item) => item.id === id);
  const notFound = (what: string) => HttpResponse.json(errorBody("NOT_FOUND", `${what} não encontrado(a)`), { status: 404 });

  return [
    http.get(url("/v1/brain/profile"), ({ request }) => deny(request, MANAGERS) ?? HttpResponse.json(active())),
    http.put(url("/v1/brain/profile"), async ({ request }) => {
      const denied = deny(request, MANAGERS);
      if (denied) return denied;
      const { profile } = (await request.json()) as { profile: S["AgentProfileInput"] };
      const created = newProfile(profile, true);
      for (const item of state().profiles) item.isActive = false;
      state().profiles.push(created);
      return HttpResponse.json(created);
    }),
    http.get(url("/v1/brain/profile/canary"), ({ request }) => deny(request, MANAGERS) ?? HttpResponse.json({ canary: state().canary })),
    http.put(url("/v1/brain/profile/canary"), async ({ request }) => {
      const denied = deny(request, MANAGERS);
      if (denied) return denied;
      const { profile, percent } = (await request.json()) as { profile: S["AgentProfileInput"]; percent?: number };
      const created = newProfile(profile, false);
      state().profiles.push(created);
      state().canary = { version: created.version, percent: percent ?? 10 };
      return HttpResponse.json(created);
    }),
    http.delete(url("/v1/brain/profile/canary"), ({ request }) => {
      const denied = deny(request, MANAGERS);
      if (denied) return denied;
      state().canary = null;
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(url("/v1/brain/profile/versions/:version/activate"), ({ request, params }) => {
      const denied = deny(request, MANAGERS);
      if (denied) return denied;
      const target = state().profiles.find((item) => item.version === Number(params.version));
      if (!target) return notFound("Versão");
      for (const item of state().profiles) item.isActive = item === target;
      target.activatedAt = new Date().toISOString();
      if (state().canary?.version === target.version) state().canary = null;
      return HttpResponse.json(target);
    }),
    http.get(url("/v1/settings/ai"), ({ request }) => deny(request, ["admin", "manager", "agent"]) ?? HttpResponse.json(aiSettings())),
    http.put(url("/v1/settings/ai"), async ({ request }) => {
      const denied = deny(request, ADMIN);
      if (denied) return denied;
      const body = (await request.json()) as {
        enabled?: boolean;
        handoffThreshold?: number;
        handoffTriggers?: Partial<S["AiSettings"]["handoffTriggers"]>;
      };
      if (body.enabled && !aiSettings().canEnable) {
        return HttpResponse.json(errorBody("CONFLICT", "Envie o formulário do cérebro antes de ligar a IA"), { status: 409 });
      }
      const { handoffTriggers, ...rest } = body;
      Object.assign(state().settings, rest);
      Object.assign(state().settings.handoffTriggers, handoffTriggers);
      return HttpResponse.json(aiSettings());
    }),
    http.post(url("/v1/brain/playground"), async ({ request }) => {
      const denied = deny(request, MANAGERS);
      if (denied) return denied;
      const { history } = (await request.json()) as { history: { role: string; text: string }[] };
      const last = history.at(-1)?.text ?? "";
      const wantsHuman = /atendente|pessoa|humano/i.test(last);
      return HttpResponse.json({
        status: wantsHuman ? ("handoff" as const) : ("replied" as const),
        replies: wantsHuman ? ["Claro! Vou chamar alguém da equipe para falar com você."] : [`Entendi! Sobre "${last}": posso te fazer duas perguntas rápidas?`],
        ...(wantsHuman ? { handoff: { reason: "lead_requested_human", summary: "Lead pediu atendente." } } : {}),
        reviewerVerdict: "approved",
        toolCalls: [],
        costUsd: 0.002,
        model: "claude-sonnet-5-5",
      });
    }),

    http.get(url("/v1/onboarding/form"), ({ request }) => {
      const denied = deny(request, MANAGERS);
      if (denied) return denied;
      const segment = new URL(request.url).searchParams.get("segment") as S["FormDefinition"]["segment"] | null;
      return HttpResponse.json({ ...MOCK_FORM, segment: segment ?? MOCK_FORM.segment });
    }),
    http.get(url("/v1/onboarding"), ({ request }) => {
      const denied = deny(request, MANAGERS);
      if (denied) return denied;
      const answers = answersOf();
      const gaps = missing(answers);
      const required = MOCK_FORM.sections.flatMap((section) => section.fields.filter((field) => field.required)).length;
      return HttpResponse.json<S["OnboardingState"]>({
        formVersion: MOCK_FORM.version,
        segment: MOCK_FORM.segment,
        draft: state().draft,
        latest: state().submissions.at(-1) ?? null,
        progress: required ? (required - gaps.length) / required : 1,
        missing: gaps,
        submitted: state().submissions.length > 0,
        aiEnabled: state().settings.enabled,
      });
    }),
    http.put(url("/v1/onboarding/draft"), async ({ request }) => {
      const denied = deny(request, MANAGERS);
      if (denied) return denied;
      const { answers } = (await request.json()) as { answers: S["OnboardingAnswers"] };
      const now = new Date().toISOString();
      state().draft = {
        id: state().draft?.id ?? mockId(),
        status: "draft",
        version: null,
        formVersion: MOCK_FORM.version,
        segment: null,
        submittedBy: null,
        submittedAt: null,
        processedAt: null,
        processingError: null,
        agentProfileVersion: null,
        createdAt: state().draft?.createdAt ?? now,
        updatedAt: now,
        answers,
      };
      return HttpResponse.json(state().draft);
    }),
    http.post(url("/v1/onboarding/submit"), async ({ request }) => {
      const denied = deny(request, MANAGERS);
      if (denied) return denied;
      const body = (await request.json()) as { answers?: S["OnboardingAnswers"] };
      const answers = body.answers ?? answersOf();
      const gaps = missing(answers);
      if (gaps.length) {
        return HttpResponse.json(
          { error: { ...errorBody("VALIDATION_ERROR", "Faltam respostas obrigatórias").error, details: gaps.map((path) => ({ path: `answers.${path}`, message: "required" })) } },
          { status: 400 },
        );
      }
      const now = new Date().toISOString();
      const submission: S["OnboardingSubmission"] = {
        id: mockId(),
        status: "submitted",
        version: state().submissions.length + 1,
        formVersion: MOCK_FORM.version,
        segment: MOCK_FORM.segment,
        submittedBy: null,
        submittedAt: now,
        processedAt: now,
        processingError: null,
        agentProfileVersion: active().version,
        createdAt: now,
        updatedAt: now,
        answers,
      };
      state().submissions.push(submission);
      state().draft = null;
      return HttpResponse.json(submission);
    }),
    http.get(url("/v1/onboarding/submissions"), ({ request }) =>
      deny(request, MANAGERS) ??
      HttpResponse.json({
        items: [...state().submissions].reverse().map((item) => {
          const summary: Partial<S["OnboardingSubmission"]> = { ...item };
          delete summary.answers;
          return summary;
        }),
      }),
    ),

    http.get(url("/v1/integrations/google-lead-form"), ({ request }) =>
      deny(request, ADMIN) ?? HttpResponse.json({ webhookPath: "/webhooks/google/lead-form/mock-tenant", key: "mock-google-key" }),
    ),
    http.get(url("/v1/integrations"), ({ request }) => deny(request, ADMIN) ?? HttpResponse.json({ items: state().integrations })),
    http.put(url("/v1/integrations/:provider"), async ({ request, params }) => {
      const denied = deny(request, ADMIN);
      if (denied) return denied;
      const item = state().integrations.find((candidate) => candidate.provider === params.provider);
      if (!item) return notFound("Conector");
      const body = (await request.json()) as { enabled?: boolean; config?: Record<string, unknown>; secrets?: Record<string, string | null> };
      const now = new Date().toISOString();
      if (body.config) item.config = { ...item.config, ...body.config };
      for (const [key, value] of Object.entries(body.secrets ?? {})) {
        const hint = item.secrets.find((secret) => secret.key === key);
        if (hint) Object.assign(hint, { set: value !== null, last4: value ? value.slice(-4) : null, updatedAt: value ? now : null });
      }
      if (body.enabled !== undefined) item.enabled = body.enabled;
      if (!item.configured) Object.assign(item, { configured: true, enabled: body.enabled ?? true });
      item.updatedAt = now;
      return HttpResponse.json(item);
    }),
    http.post(url("/v1/integrations/:provider/test"), ({ request, params }) => {
      const denied = deny(request, ADMIN);
      if (denied) return denied;
      const item = state().integrations.find((candidate) => candidate.provider === params.provider);
      if (!item) return notFound("Conector");
      const missingSecret = item.secrets.some((secret) => !secret.set) && item.provider !== "anthropic";
      Object.assign(item, {
        lastTestStatus: missingSecret ? "error" : "ok",
        lastTestError: missingSecret ? "Credencial ausente" : null,
        lastTestedAt: new Date().toISOString(),
      });
      return HttpResponse.json(item);
    }),
    http.delete(url("/v1/integrations/:provider"), ({ request, params }) => {
      const denied = deny(request, ADMIN);
      if (denied) return denied;
      const item = state().integrations.find((candidate) => candidate.provider === params.provider);
      if (item) Object.assign(item, { configured: false, enabled: false, config: {}, lastTestStatus: "untested" });
      return new HttpResponse(null, { status: 204 });
    }),

    http.get(url("/v1/mcp-servers"), ({ request }) => deny(request, ADMIN) ?? HttpResponse.json({ items: state().mcpServers })),
    http.post(url("/v1/mcp-servers"), async ({ request }) => {
      const denied = deny(request, ADMIN);
      if (denied) return denied;
      const body = (await request.json()) as { name: string; url: string; description?: string | null; token?: string | null };
      const now = new Date().toISOString();
      const created: S["McpServer"] = {
        id: mockId(),
        name: body.name,
        url: body.url,
        description: body.description ?? null,
        enabled: false,
        token: { set: Boolean(body.token), last4: body.token ? body.token.slice(-4) : null, updatedAt: body.token ? now : null },
        lastTestStatus: "untested",
        lastTestedAt: null,
        lastTestError: null,
        lastDiscoveredAt: null,
        createdAt: now,
        updatedAt: now,
        tools: [],
      };
      state().mcpServers.push(created);
      return HttpResponse.json(created, { status: 201 });
    }),
    http.patch(url("/v1/mcp-servers/:id"), async ({ request, params }) => {
      const denied = deny(request, ADMIN);
      if (denied) return denied;
      const item = server(params.id);
      if (!item) return notFound("Servidor");
      const body = (await request.json()) as { enabled?: boolean };
      if (body.enabled !== undefined) item.enabled = body.enabled;
      return HttpResponse.json(item);
    }),
    http.delete(url("/v1/mcp-servers/:id"), ({ request, params }) => {
      const denied = deny(request, ADMIN);
      if (denied) return denied;
      state().mcpServers = state().mcpServers.filter((item) => item.id !== params.id);
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(url("/v1/mcp-servers/:id/test"), ({ request, params }) => {
      const denied = deny(request, ADMIN);
      if (denied) return denied;
      const item = server(params.id);
      if (!item) return notFound("Servidor");
      Object.assign(item, { lastTestStatus: "ok", lastTestError: null, lastTestedAt: new Date().toISOString() });
      return HttpResponse.json(item);
    }),
    http.post(url("/v1/mcp-servers/:id/discover"), ({ request, params }) => {
      const denied = deny(request, ADMIN);
      if (denied) return denied;
      const item = server(params.id);
      if (!item) return notFound("Servidor");
      const now = new Date().toISOString();
      const names = ["consultar_horarios", "agendar_visita"].filter((name) => !item.tools.some((tool) => tool.name === name));
      item.tools.push(
        ...names.map((name) => ({
          id: mockId(),
          name,
          description: name === "agendar_visita" ? "Agenda uma visita técnica." : "Lista horários livres.",
          inputSchema: null,
          mode: "action" as const,
          enabled: false,
          available: true,
          enabledAt: null,
          discoveredAt: now,
        })),
      );
      item.lastDiscoveredAt = now;
      return HttpResponse.json({ server: item, added: names.length, changed: 0, removed: 0 });
    }),
    http.patch(url("/v1/mcp-servers/:id/tools/:toolId"), async ({ request, params }) => {
      const denied = deny(request, ADMIN);
      if (denied) return denied;
      const item = server(params.id);
      const tool = item?.tools.find((candidate) => candidate.id === params.toolId);
      if (!item || !tool) return notFound("Ferramenta");
      const body = (await request.json()) as { enabled?: boolean; mode?: "read" | "action" };
      if (body.enabled && !tool.available) {
        return HttpResponse.json(errorBody("CONFLICT", "Ferramenta indisponível no servidor"), { status: 409 });
      }
      if (body.mode) tool.mode = body.mode;
      if (body.enabled !== undefined) Object.assign(tool, { enabled: body.enabled, enabledAt: body.enabled ? new Date().toISOString() : null });
      return HttpResponse.json(item);
    }),

    http.get(url("/v1/instances"), ({ request }) => {
      const denied = deny(request, MANAGERS);
      if (denied) return denied;
      const items = state().instances;
      return HttpResponse.json({
        items,
        summary: {
          connected: items.filter((item) => item.status === "CONNECTED" && item.healthStatus !== "reserve").length,
          reserves: items.filter((item) => item.healthStatus === "reserve").length,
          pausedByGuard90d: 0,
          messagesSentToday: 412,
          rampTiers: [
            { fromDay: 0, maxNewConversationsPerDay: 20, maxMessagesPerMinute: 4 },
            { fromDay: 7, maxNewConversationsPerDay: 40, maxMessagesPerMinute: 6 },
            { fromDay: 14, maxNewConversationsPerDay: 80, maxMessagesPerMinute: 8 },
            { fromDay: 30, maxNewConversationsPerDay: 150, maxMessagesPerMinute: 10 },
          ],
        },
      });
    }),
    http.get(url("/v1/instances/events"), ({ request }) => {
      const denied = deny(request, MANAGERS);
      if (denied) return denied;
      const instanceId = new URL(request.url).searchParams.get("instanceId");
      return HttpResponse.json({ items: state().guardEvents.filter((event) => !instanceId || event.instanceId === instanceId) });
    }),
    ...(["pause", "resume"] as const).map((action) =>
      http.post(url(`/v1/instances/:id/${action}`), ({ request, params }) => {
        const denied = deny(request, ADMIN);
        if (denied) return denied;
        const item = state().instances.find((candidate) => candidate.id === params.id);
        if (!item) return notFound("Número");
        if (action === "pause") Object.assign(item, { healthStatus: "paused", status: "PAUSED" });
        else Object.assign(item, { healthStatus: "healthy", status: "CONNECTED", sendingPausedUntil: null });
        return new HttpResponse(null, { status: 204 });
      }),
    ),

    http.post(url("/v1/instances"), async ({ request }) => {
      const denied = deny(request, ADMIN);
      if (denied) return denied;
      const body = (await request.json()) as { label?: string };
      const created: S["InstanceHealth"] = {
        ...state().instances[0]!,
        id: mockId(),
        label: body.label ?? null,
        phone: null,
        status: "DISCONNECTED",
        healthStatus: "ramp",
        connectedSince: null,
        daysConnected: 0,
        ramp: { tierIndex: 0, maxNewConversationsPerDay: 20, maxMessagesPerMinute: 4, throttleFactor: 1, throttledToZero: false },
        newConversationsToday: 0,
        unansweredRate24h: null,
        optOutRate24h: null,
        recentAlerts: false,
      };
      state().instances.push(created);
      return HttpResponse.json({ id: created.id, label: created.label, status: created.status }, { status: 201 });
    }),
    http.post(url("/v1/instances/:id/pair"), async ({ request, params }) => {
      const denied = deny(request, ADMIN);
      if (denied) return denied;
      const item = state().instances.find((candidate) => candidate.id === params.id);
      if (!item) return notFound("Número");
      const body = (await request.json()) as { method?: "qr" | "code"; phone?: string };
      if (body.method === "code" && !body.phone) {
        return HttpResponse.json(errorBody("VALIDATION_ERROR", "phone é obrigatório no método code"), { status: 400 });
      }
      item.status = "PAIRING";
      const expiresAt = new Date(Date.now() + 60_000).toISOString();
      return HttpResponse.json(
        body.method === "code" ? { method: "code" as const, code: "ABCD1234", expiresAt } : { method: "qr" as const, qr: `2@mock-qr-${item.id}`, expiresAt },
      );
    }),
    http.post(url("/v1/knowledge-docs/upload"), async ({ request }) => {
      const denied = deny(request, MANAGERS);
      if (denied) return denied;
      const form = await request.formData();
      const file = form.get("file");
      if (!(file instanceof File) || !/\.(pdf|txt|md|csv)$/i.test(file.name)) {
        return HttpResponse.json(errorBody("UNPROCESSABLE", "Formato não suportado: envie PDF com texto, TXT, MD ou CSV"), { status: 422 });
      }
      const now = new Date().toISOString();
      const title = form.get("title");
      const doc = {
        id: mockId(),
        title: typeof title === "string" && title ? title : file.name,
        content: await file.text(),
        sourceUrl: null,
        active: true,
        createdAt: now,
        updatedAt: now,
      };
      mockDb.knowledgeDocs.unshift(doc);
      return HttpResponse.json(doc, { status: 201 });
    }),
    http.get(url("/v1/reports/overview"), ({ request }) => {
      const denied = deny(request, MANAGERS);
      if (denied) return denied;
      const params = new URL(request.url).searchParams;
      const from = params.get("from");
      const to = params.get("to");
      if (!from || !to || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to)) || Date.parse(from) >= Date.parse(to)) {
        return HttpResponse.json(errorBody("UNPROCESSABLE", "Período inválido: use datas ISO 8601 em from/to"), { status: 422 });
      }
      return HttpResponse.json(mockReportOverview(from, to));
    }),
  ];
}
