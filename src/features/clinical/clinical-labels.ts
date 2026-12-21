/** Shared labels for the clinical workspaces (Consultório, printable documents and public verification). */

export const SPECIALTY_LABELS: Record<string, string> = {
  physician: "Médico(a)",
  nutritionist: "Nutricionista",
  nurse: "Enfermeiro(a)",
  physiotherapist: "Fisioterapeuta",
};

export const SPECIALTY_SHORT_LABELS: Record<string, string> = {
  physician: "Médico",
  nutritionist: "Nutrição",
  nurse: "Enfermagem",
  physiotherapist: "Fisioterapia",
};

export const SPECIALTY_OPTIONS = [
  { value: "physician", label: "Médico(a)" },
  { value: "nutritionist", label: "Nutricionista" },
  { value: "nurse", label: "Enfermeiro(a)" },
  { value: "physiotherapist", label: "Fisioterapeuta" },
] as const;

/** Structured fields accepted by the API for each specialty assessment. */
export const SPECIALTY_ASSESSMENT_FIELDS: Record<string, { key: string; label: string; placeholder: string }[]> = {
  physician: [{ key: "anamnese", label: "Anamnese", placeholder: "Queixa principal, história da doença atual, antecedentes…" }],
  nutritionist: [
    { key: "recordatorio24h", label: "Recordatório 24h", placeholder: "Refeições, horários, porções e hidratação" },
    { key: "plano", label: "Plano alimentar", placeholder: "Condutas e orientações alimentares" },
    { key: "metas", label: "Metas", placeholder: "Metas nutricionais e prazos" },
  ],
  physiotherapist: [
    { key: "avaliacaoFuncional", label: "Avaliação funcional", placeholder: "Marcha, mobilidade, dor e limitações funcionais" },
    { key: "testesForca", label: "Testes de força", placeholder: "Força muscular por grupo, testes especiais" },
    { key: "adm", label: "ADM (amplitude de movimento)", placeholder: "Amplitudes articulares medidas" },
  ],
  nurse: [
    { key: "sae", label: "SAE (Sistematização da Assistência de Enfermagem)", placeholder: "Diagnósticos e intervenções de enfermagem" },
    { key: "evolucao", label: "Evolução de enfermagem", placeholder: "Evolução do quadro e cuidados prestados" },
    { key: "procedimentos", label: "Procedimentos", placeholder: "Curativos, medicações, aferições…" },
    { key: "vacinas", label: "Vacinas", placeholder: "Vacinas aplicadas ou pendentes" },
  ],
};

export const SPECIALTY_FIELD_LABELS: Record<string, string> = {
  recordatorio24h: "Recordatório 24h",
  plano: "Plano alimentar",
  metas: "Metas",
  avaliacaoFuncional: "Avaliação funcional",
  avaliacao_funcional: "Avaliação funcional",
  testesForca: "Testes de força",
  testes_forca: "Testes de força",
  adm: "ADM",
  sae: "SAE",
  evolucao: "Evolução de enfermagem",
  procedimentos: "Procedimentos",
  vacinas: "Vacinas",
  anamnese: "Anamnese",
};

export const DOCUMENT_KINDS = [
  { value: "medical_certificate", label: "Atestado médico", defaultTitle: "Atestado médico", description: "Afastamento ou dispensa por motivo de saúde." },
  { value: "attendance_declaration", label: "Declaração de comparecimento", defaultTitle: "Declaração de comparecimento", description: "Comprova presença em consulta ou procedimento." },
  { value: "referral", label: "Encaminhamento", defaultTitle: "Encaminhamento", description: "Encaminha o paciente a outra especialidade ou serviço." },
  { value: "medical_report", label: "Laudo médico", defaultTitle: "Laudo médico", description: "Relato clínico de achados, conclusão e CID." },
  { value: "exam_request", label: "Solicitação de exames", defaultTitle: "Solicitação de exames", description: "Pede exames laboratoriais ou de imagem." },
] as const;

export const DOCUMENT_KIND_LABELS: Record<string, string> = Object.fromEntries(DOCUMENT_KINDS.map((k) => [k.value, k.label]));
export const DOCUMENT_DEFAULT_TITLES: Record<string, string> = Object.fromEntries(DOCUMENT_KINDS.map((k) => [k.value, k.defaultTitle]));
export const DOCUMENT_STATUS_LABELS: Record<string, string> = { issued: "Emitido", cancelled: "Cancelado" };

export const DOCUMENT_FIELD_LABELS: Record<string, string> = {
  text: "Conteúdo",
  content: "Conteúdo",
  purpose: "Finalidade",
  cid: "CID-10",
  reason: "Motivo",
  days: "Dias de afastamento",
  restDays: "Dias de repouso",
  date: "Data",
  time: "Horário",
  period: "Período",
  notes: "Observações",
  observation: "Observação",
  observations: "Observações",
  specialty: "Especialidade",
  diagnosis: "Diagnóstico",
  summary: "Resumo clínico",
  priority: "Prioridade",
  conclusion: "Conclusão",
  findings: "Achados",
  impression: "Impressão",
  exams: "Exames solicitados",
  items: "Itens",
  tests: "Testes",
  instructions: "Orientações",
  description: "Descrição",
};

export const PRIORITY_LABELS: Record<string, string> = { routine: "Rotina", priority: "Prioritário", urgent: "Urgente" };

export const TIMELINE_TYPE_LABELS: Record<string, string> = {
  appointment: "Consulta",
  clinical_note: "Prontuário",
  measurement: "Composição corporal",
  exam: "Exame",
  prescription: "Receita",
  check_in: "Check-in",
  report: "Relatório",
  evolution_ai: "IA · Evolução",
  ai_analysis: "IA · Análise",
  vital_signs: "Sinais vitais",
  specialty_assessment: "Avaliação por especialidade",
  clinical_document: "Documento clínico",
};

/** Formats assessment/document body values (string, list or key/value record) for display and print. */
export function formatFieldValue(value: unknown, field?: string): string {
  if (value == null) return "—";
  if (typeof value === "string") {
    const text = value.trim();
    if (!text) return "—";
    if (field === "priority") return PRIORITY_LABELS[text] ?? text;
    if (field === "specialty") return SPECIALTY_LABELS[text] ?? text;
    return text;
  }
  if (typeof value === "number") return field === "days" || field === "restDays" ? `${value} dia(s)` : String(value);
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (Array.isArray(value)) {
    if (value.length === 0) return "—";
    return value
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object" && "name" in item) {
          const named = item as { name?: unknown; notes?: unknown };
          return `${String(named.name ?? "")}${named.notes ? ` (${String(named.notes)})` : ""}`;
        }
        return formatFieldValue(item);
      })
      .join("; ");
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return "—";
    return entries.map(([k, v]) => `${SPECIALTY_FIELD_LABELS[k] ?? DOCUMENT_FIELD_LABELS[k] ?? k}: ${formatFieldValue(v)}`).join(" · ");
  }
  return String(value);
}

/** Humanized body entries (skips empty values). */
export function bodyEntries(body: Record<string, unknown>, labels: Record<string, string> = DOCUMENT_FIELD_LABELS): { key: string; label: string; value: string }[] {
  return Object.entries(body)
    .map(([key, value]) => ({ key, label: labels[key] ?? key, value: formatFieldValue(value, key) }))
    .filter((entry) => entry.value !== "—");
}
