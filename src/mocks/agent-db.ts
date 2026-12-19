import type { components } from "@/lib/api/schema";

type S = components["schemas"];

/** Mock state for the agent, brain form, connectors and MCP screens. */
export interface AgentMockState {
  profiles: S["AgentProfileVersion"][];
  canary: { version: number; percent: number } | null;
  settings: { enabled: boolean; handoffThreshold: number };
  draft: S["OnboardingSubmission"] | null;
  submissions: S["OnboardingSubmission"][];
  integrations: S["Integration"][];
  mcpServers: S["McpServer"][];
}

export const MOCK_FORM: S["FormDefinition"] = {
  version: 1,
  segment: "generic",
  sections: [
    {
      key: "company",
      title: "Empresa",
      required: true,
      fields: [
        { key: "name", label: "Nome da empresa", type: "text", required: true },
        {
          key: "segment",
          label: "Segmento",
          type: "select",
          required: true,
          options: [
            { value: "clinic", label: "Clínica (médica, odontológica, estética)" },
            { value: "real_estate", label: "Imobiliária" },
            { value: "education", label: "Educação / cursos" },
            { value: "generic", label: "Serviços e varejo" },
          ],
        },
        { key: "city", label: "Cidade", type: "text", required: true },
        { key: "website", label: "Site", type: "url" },
        { key: "socialLinks", label: "Redes sociais", type: "tags", maxItems: 10 },
      ],
    },
    {
      key: "offer",
      title: "Oferta",
      required: true,
      fields: [
        {
          key: "items",
          label: "Serviços ou produtos",
          type: "list",
          required: true,
          minItems: 1,
          fields: [
            { key: "name", label: "Nome", type: "text", required: true },
            { key: "price", label: "Preço ou faixa", type: "text" },
          ],
        },
        { key: "payment", label: "Formas de pagamento", type: "multiselect", options: [
          { value: "pix", label: "Pix" },
          { value: "card", label: "Cartão" },
          { value: "boleto", label: "Boleto" },
        ] },
      ],
    },
    {
      key: "persona",
      title: "Persona",
      required: true,
      fields: [
        { key: "name", label: "Nome do assistente", type: "text", required: true },
        { key: "emojis", label: "Pode usar emojis", type: "boolean" },
        { key: "examples", label: "Frases de exemplo", type: "textarea", help: "3 a 5 frases no jeito da empresa." },
      ],
    },
    {
      key: "materials",
      title: "Materiais",
      required: false,
      fields: [{ key: "files", label: "Arquivos", type: "files", maxItems: 20 }],
    },
  ],
};

export function createAgentState(now: number): AgentMockState {
  const at = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();
  const secret = (key: string, last4: string | null = null) => ({
    key,
    set: last4 !== null,
    last4,
    updatedAt: last4 ? at(60 * 24) : null,
  });
  const integration = (
    provider: S["Integration"]["provider"],
    group: S["Integration"]["group"],
    secrets: S["SecretHint"][],
    extra: Partial<S["Integration"]> = {},
  ): S["Integration"] => ({
    provider,
    group,
    configured: false,
    enabled: false,
    config: {},
    secrets,
    lastTestStatus: "untested",
    lastTestedAt: null,
    lastTestError: null,
    updatedAt: null,
    ...extra,
  });
  return {
    profiles: [
      {
        version: 12,
        isActive: true,
        note: null,
        createdBy: null,
        createdAt: at(60 * 24 * 3),
        activatedAt: at(60 * 24 * 3),
        profile: {
          companyName: "Sol & Cia Energia",
          offer: "Energia solar residencial",
          audience: "Donos de casa com conta de luz alta",
          differentiators: [],
          persona: { name: "Assistente virtual da Sol & Cia", tone: "consultivo", speechExamples: [] },
          qualificationCriteria: [
            { field: "bill", label: "Conta de luz acima de R$ 300", weight: 30, description: "Pergunta o valor médio" },
            { field: "own_home", label: "Imóvel próprio", weight: 25, description: "Pergunta direta" },
            { field: "city", label: "Cidade atendida", weight: 20, description: "Compara com a lista de cidades" },
            { field: "timeline", label: "Quer instalar em até 6 meses", weight: 15, description: "Pergunta o prazo" },
            { field: "decision_maker", label: "Decisor identificado", weight: 10, description: "Pergunta quem decide" },
          ],
          neverSay: [],
          segment: "generic",
          conversationGoal:
            "Você atende leads de energia solar residencial. Descubra o valor da conta de luz, se o imóvel é próprio, a cidade, o prazo e quem decide. Ofereça visita técnica gratuita quando o lead estiver qualificado.",
          addressForm: "voce",
          emojiPolicy: "few",
          forbiddenWords: [],
          handoffTopics: [],
          disqualifiers: [],
          afterHours: "",
        },
      },
    ],
    canary: null,
    settings: { enabled: true, handoffThreshold: 70 },
    draft: null,
    submissions: [],
    integrations: [
      integration("anthropic", "ai", [secret("apiKey")], {
        configured: true,
        enabled: true,
        config: { keySource: "platform", mainModel: "claude-sonnet-5-5", fastModel: "claude-haiku-5-5", effort: "low" },
        lastTestStatus: "ok",
        lastTestedAt: at(90),
        updatedAt: at(60 * 24),
      }),
      integration("voyage", "ai", [secret("apiKey", "9f2c")], { configured: true, enabled: true, config: { model: "voyage-3" } }),
      integration("transcription", "ai", [secret("apiKey")]),
      integration("meta", "ads", [secret("appSecret"), secret("verifyToken"), secret("pageAccessToken"), secret("conversionsApiToken")]),
      integration("google_ads", "ads", [
        secret("leadFormKey"),
        secret("oauthClientId"),
        secret("oauthClientSecret"),
        secret("oauthRefreshToken"),
        secret("developerToken"),
      ]),
      integration("google_calendar", "calendar", [secret("oauthRefreshToken")]),
    ],
    mcpServers: [],
  };
}
