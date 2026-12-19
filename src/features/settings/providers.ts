import type { Provider } from "./hooks";

/**
 * Labels and non-secret config fields per connector (UI only; mirrors the config schemas in
 * packages/shared/src/connectors.ts). Secret names come from the API (`secrets[].key`).
 */
export type ConfigField = {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "list";
  options?: { value: string; label: string }[];
  pattern?: { value: RegExp; message: string };
  help?: string;
};

export const PROVIDERS: Record<Provider, { title: string; description: string; fields: ConfigField[] }> = {
  anthropic: {
    title: "IA (Claude)",
    description: "Modelos que conversam com os leads. Só modelos Claude.",
    fields: [
      {
        key: "keySource",
        label: "Origem da chave",
        type: "select",
        options: [
          { value: "platform", label: "Chave da plataforma" },
          { value: "own", label: "Chave própria" },
        ],
      },
      { key: "mainModel", label: "Modelo principal", type: "text", pattern: { value: /^claude-[a-z0-9.-]+$/, message: "Use um modelo Claude (claude-…)." } },
      { key: "fastModel", label: "Modelo rápido", type: "text", pattern: { value: /^claude-[a-z0-9.-]+$/, message: "Use um modelo Claude (claude-…)." } },
      {
        key: "effort",
        label: "Esforço",
        type: "select",
        options: ["low", "medium", "high", "xhigh", "max"].map((value) => ({ value, label: value })),
      },
      { key: "monthlySpendLimitUsd", label: "Limite de gasto mensal (US$)", type: "number", help: "Vazio = sem limite." },
    ],
  },
  openai: {
    title: "IA (OpenAI)",
    description: "Modelos OpenAI que conversam com os leads.",
    fields: [
      {
        key: "keySource",
        label: "Origem da chave",
        type: "select",
        options: [
          { value: "platform", label: "Chave da plataforma" },
          { value: "own", label: "Chave própria" },
        ],
      },
      { key: "mainModel", label: "Modelo principal", type: "text" },
      { key: "fastModel", label: "Modelo rápido", type: "text" },
      {
        key: "effort",
        label: "Esforço",
        type: "select",
        options: ["low", "medium", "high", "xhigh", "max"].map((value) => ({ value, label: value })),
      },
      { key: "monthlySpendLimitUsd", label: "Limite de gasto mensal (US$)", type: "number", help: "Vazio = sem limite." },
    ],
  },
  voyage: {
    title: "Embeddings (Voyage)",
    description: "Busca na base de conhecimento. Trocar o modelo exige reindexar.",
    fields: [{ key: "model", label: "Modelo", type: "text" }],
  },
  transcription: {
    title: "Transcrição de áudio",
    description: "Transforma os áudios dos leads em texto.",
    fields: [
      {
        key: "provider",
        label: "Provedor",
        type: "select",
        options: [
          { value: "deepgram", label: "Deepgram" },
          { value: "whisper", label: "Whisper" },
        ],
      },
      { key: "language", label: "Idioma", type: "text" },
    ],
  },
  meta: {
    title: "Meta (Facebook e Instagram)",
    description: "Leads de anúncios e conversões (Conversions API).",
    fields: [
      { key: "appId", label: "App ID", type: "text" },
      { key: "pageIds", label: "IDs das páginas", type: "list", help: "Separe por vírgula." },
      { key: "datasetId", label: "Pixel / dataset", type: "text" },
    ],
  },
  google_ads: {
    title: "Google Ads",
    description: "Formulários de lead e conversões offline.",
    fields: [
      { key: "customerId", label: "Customer ID", type: "text", pattern: { value: /^\d{10}$/, message: "10 dígitos, sem traços." } },
      { key: "conversionActionId", label: "Ação de conversão", type: "text" },
    ],
  },
  google_calendar: {
    title: "Google Agenda",
    description: "Horários livres e agendamentos feitos pela IA.",
    fields: [
      { key: "calendarId", label: "Agenda", type: "text" },
      { key: "defaultDurationMinutes", label: "Duração padrão (min)", type: "number" },
    ],
  },
};

export const SECRET_LABELS: Record<string, string> = {
  apiKey: "Chave de API",
  appSecret: "App secret",
  verifyToken: "Verify token",
  pageAccessToken: "Token da página",
  conversionsApiToken: "Token da Conversions API",
  leadFormKey: "Chave do formulário de lead",
  oauthClientId: "OAuth client ID",
  oauthClientSecret: "OAuth client secret",
  oauthRefreshToken: "OAuth refresh token",
  developerToken: "Developer token",
};

export const GROUP_LABELS = { ai: "IA", ads: "Anúncios", calendar: "Agenda" } as const;
