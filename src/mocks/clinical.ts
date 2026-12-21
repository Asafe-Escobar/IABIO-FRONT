/**
 * In-memory mock of the clinical CRM + PEP endpoints (dev:mock and tests), mirroring the API's
 * sector rules: doctor endpoints require role doctor, patient endpoints role patient and only
 * return the mock patient's own published/signed data, reception (admin/manager/agent) gets the
 * commercial endpoints and the administrative check-in alerts only.
 */
import { HttpResponse, http } from "msw";

import type { ErrorResponse, User } from "@/lib/api/types";

import { MOCK_TENANT_ID } from "./fixtures";

interface Helpers {
  url: (path: string) => string;
  authenticate: (request: Request) => User | null;
  errorBody: (code: ErrorResponse["error"]["code"], message: string) => ErrorResponse;
}

type Role = User["role"];
const DOCTOR: Role[] = ["doctor", "admin"];
const PATIENT: Role[] = ["patient"];
const RECEPTION: Role[] = ["admin", "manager", "agent"];
/** /v1/contacts is open to reception and the clinical team (doctors register their own patients). */
const CONTACTS: Role[] = ["admin", "manager", "agent", "doctor"];
const EXAM_MIME_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
const EXAM_FILE_MAX_BYTES = 10 * 1024 * 1024;

const iso = (daysAgo = 0) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();
const newId = () => crypto.randomUUID();
const PATIENT_ONE = "p-0001";
const pdfBytes = { bytes: new Uint8Array([37, 80, 68, 70]), mimeType: "application/pdf" };

/** Bytes of uploaded exam attachments (private, served only through the guarded GET routes). */
const examAttachmentFiles = new Map<string, { bytes: Uint8Array; mimeType: string }>();

export interface ClinicalMockState {
  patients: { id: string; name: string; phoneE164?: string; email?: string | null; createdAt?: string }[];
  notes: {
    id: string;
    patientContactId: string;
    doctorUserId: string;
    subjective: string;
    objective: string;
    assessment: string;
    plan: string;
    icdCodes: string[];
    privateNotes: string | null;
    status: "draft" | "validated";
    createdAt: string;
    validatedAt: string | null;
    authorName?: string | null;
    authorSpecialty?: "physician" | "nutritionist" | "nurse";
  }[];
  careMessages: { id: string; patientContactId: string; sender: "patient" | "team"; body: string; routedTo: "reception" | "clinical" | null; createdAt: string }[];
  evolutionReadings: {
    id: string;
    tenantId: string;
    patientContactId: string;
    source: "check_in" | "exam" | "measurement" | "manual";
    promptVersion: string;
    model: string;
    analysis: { summary: string; trends: string[]; alerts: { level: "info" | "warning" | "critical"; text: string }[]; suggestedQuestions: string[]; nextSteps: string[] };
    tokensIn: number;
    tokensOut: number;
    createdAt: string;
    updatedAt: string;
  }[];
  aiAnalyses: {
    id: string;
    patientContactId: string;
    requestedBy: string;
    requestedSpecialty: "physician" | "nutritionist" | "nurse" | null;
    focus: string | null;
    promptVersion: string;
    model: string;
    analysis: { summary: string; trends: string[]; alerts: { level: "info" | "warning" | "critical"; text: string }[]; suggestedQuestions: string[]; nextSteps: string[] };
    tokensIn: number;
    tokensOut: number;
    latencyMs: number;
    createdAt: string;
    updatedAt: string;
  }[];
  measurements: {
    id: string;
    patientContactId: string;
    measuredAt: string;
    weightKg: number | null;
    bodyFatPct: number | null;
    leanMassKg: number | null;
    skeletalMuscleKg: number | null;
    visceralFat: number | null;
    bmrKcal: number | null;
    source: "manual" | "bioimpedance_ocr" | "dexa_ocr" | "wearable";
  }[];
  exams: {
    id: string;
    patientContactId: string;
    collectedAt: string;
    labName: string | null;
    source: "manual" | "ocr_pdf" | "hl7_fhir" | "dicom" | "patient_upload";
    status: "pending_review" | "reviewed";
    analytes: { id: string; name: string; label: string | null; value: number; unit: string | null; status: string; critical: boolean }[];
    attachments?: { id: string; fileName: string; mimeType: string; sizeBytes: number; createdAt: string }[];
  }[];
  prescriptions: {
    id: string;
    patientContactId: string;
    doctorUserId: string;
    kind: "simple" | "controlled" | "compounded" | "supplement";
    items: { name: string; dose?: string | null; frequency?: string | null }[];
    notes: string | null;
    status: "draft" | "signed" | "cancelled";
    safetyAlerts: { code: string; severity: "severe" | "moderate"; message: string; items: string[] }[];
    overrideReason: string | null;
    signedAt: string | null;
    verificationCode: string | null;
    createdAt: string;
  }[];
  alerts: {
    id: string;
    patientContactId: string;
    contactName: string;
    weekStart: string;
    energy: number;
    sleep: number;
    stress: number;
    recovery: number;
    adherence: number;
    notes: string | null;
    handledAt: string | null;
  }[];
  reports: { id: string; patientContactId: string; doctorUserId: string; title: string; summary: string; focus90Days: string | null; status: "draft" | "published"; publishedAt: string | null; createdAt: string }[];
  appointments: { id: string; contactId: string; contactName: string; doctorUserId: string | null; doctorName: string | null; type: "first_visit" | "return" | "bioimpedance" | "other"; specialty: string | null; scheduledAt: string; durationMinutes: number; status: string }[];
  waitlist: { id: string; contactId: string; contactName: string; specialty: string | null; priority: number; status: string; createdAt: string }[];
  anamnesis: { id: string; contactId: string; appointmentId: string | null; token: string; status: "pending" | "filled"; sentAt: string; filledAt: string | null }[];
  consents: { kind: string; granted: boolean; grantedAt: string | null; revokedAt: string | null }[];
  checkIns: { id: string; weekStart: string; energy: number; alertLevel: string; createdAt: string }[];
  adminAlerts: { id: string; contactId: string; contactName: string; weekStart: string; notes: string | null; handledAt: string | null }[];
}

const DURATIONS = { first_visit: 90, return: 40, bioimpedance: 20, other: 30 } as const;

function seed(): ClinicalMockState {
  examAttachmentFiles.clear();
  examAttachmentFiles.set("att-1", pdfBytes);
  return {
    patients: [
      { id: PATIENT_ONE, name: "Maria Souza" },
      { id: "p-0002", name: "João Lima" },
      { id: "p-0003", name: "Ana Clara" },
    ],
    notes: [
      { id: "n-1", patientContactId: PATIENT_ONE, doctorUserId: "3e0b4c5d-6f7a-4b8c-9d2e-3f4a5b6c7d8e", subjective: "Cansaço à tarde e sono ruim.", objective: "PA 120/80, peso 72,5 kg.", assessment: "Resistência insulínica inicial", plan: "Ajuste alimentar e caminhada 3x/semana", icdCodes: ["E88.8"], privateNotes: "Paciente ansiosa com exames.", status: "validated" as const, createdAt: iso(7), validatedAt: iso(7), authorName: "Dra. Helena Médica", authorSpecialty: "physician" as const },
      { id: "n-2", patientContactId: PATIENT_ONE, doctorUserId: "5a2d4c6e-8b9f-4d1a-9e3b-6c7d8e9f0a1b", subjective: "Recordatório alimentar: café da manhã leve, pouca proteína.", objective: "Peso 72,5 kg, gordura 25,8%.", assessment: "Déficit proteico leve", plan: "Aumentar proteína no café da manhã", icdCodes: [], privateNotes: null, status: "validated" as const, createdAt: iso(4), validatedAt: iso(4), authorName: "Dr. Rafael Nutricionista", authorSpecialty: "nutritionist" as const },
    ],
    careMessages: [{ id: "cm-1", patientContactId: PATIENT_ONE, sender: "patient" as const, body: "Olá! Posso remarcar minha consulta de retorno?", routedTo: "reception" as const, createdAt: iso(1) }],
    evolutionReadings: [
      {
        id: "ev-1",
        tenantId: MOCK_TENANT_ID,
        patientContactId: PATIENT_ONE,
        source: "check_in" as const,
        promptVersion: "evolution-reading-v1",
        model: "mock-clinical-ai",
        analysis: {
          summary: "Evolução de Maria Souza: peso em queda e adesão alta, com estresse elevado no último check-in.",
          trends: ["Peso 74,2 → 72,5 kg", "Ferritina ainda abaixo da meta"],
          alerts: [{ level: "warning" as const, text: "Estresse alto no check-in mais recente" }],
          suggestedQuestions: ["Como está o sono nas noites de treino?"],
          nextSteps: ["Reforçar recuperação e repetir ferritina em 8 semanas"],
        },
        tokensIn: 700,
        tokensOut: 180,
        createdAt: iso(3),
        updatedAt: iso(3),
      },
    ],
    aiAnalyses: [],
    measurements: [
      { id: "m-1", patientContactId: PATIENT_ONE, measuredAt: iso(30), weightKg: 74.2, bodyFatPct: 27.1, leanMassKg: 53.4, skeletalMuscleKg: 29.8, visceralFat: 8, bmrKcal: 1520, source: "bioimpedance_ocr" as const },
      { id: "m-2", patientContactId: PATIENT_ONE, measuredAt: iso(2), weightKg: 72.5, bodyFatPct: 25.8, leanMassKg: 53.9, skeletalMuscleKg: 30.2, visceralFat: 7, bmrKcal: 1510, source: "bioimpedance_ocr" as const },
    ],
    exams: [
      {
        id: "e-1",
        patientContactId: PATIENT_ONE,
        collectedAt: iso(10),
        labName: "Lab Central",
        source: "ocr_pdf" as const,
        status: "reviewed" as const,
        analytes: [
          { id: "a-1", name: "ferritina", label: "Ferritina", value: 32, unit: "ng/mL", status: "below_target", critical: false },
          { id: "a-2", name: "vitamina_d", label: "Vitamina D", value: 48, unit: "ng/mL", status: "in_target", critical: false },
        ],
        attachments: [{ id: "att-1", fileName: "hemograma.pdf", mimeType: "application/pdf", sizeBytes: 4, createdAt: iso(10) }],
      },
    ],
    prescriptions: [
      { id: "rx-1", patientContactId: PATIENT_ONE, doctorUserId: "3e0b4c5d-6f7a-4b8c-9d2e-3f4a5b6c7d8e", kind: "supplement" as const, items: [{ name: "Vitamina D", dose: "2000 UI", frequency: "1x ao dia pela manhã" }], notes: "Tomar com refeição.", status: "signed" as const, safetyAlerts: [], overrideReason: null, signedAt: iso(6), verificationCode: "qr-8f2c1a9e", createdAt: iso(6) },
      { id: "rx-2", patientContactId: "p-0002", doctorUserId: "3e0b4c5d-6f7a-4b8c-9d2e-3f4a5b6c7d8e", kind: "simple" as const, items: [{ name: "Dipirona 500 mg", dose: "1 comprimido" }], notes: null, status: "draft" as const, safetyAlerts: [{ code: "allergy", severity: "severe" as const, message: "Alergia registrada a dipirona", items: ["Dipirona 500 mg"] }], overrideReason: null, signedAt: null, verificationCode: null, createdAt: iso(1) },
    ],
    alerts: [
      { id: "al-1", patientContactId: PATIENT_ONE, contactName: "Maria Souza", weekStart: iso(3), energy: 2, sleep: 3, stress: 5, recovery: 2, adherence: 3, notes: "Semana puxada, treinos falharam.", handledAt: null },
    ],
    reports: [
      { id: "rep-1", patientContactId: PATIENT_ONE, doctorUserId: "3e0b4c5d-6f7a-4b8c-9d2e-3f4a5b6c7d8e", title: "Seu plano dos próximos 90 dias", summary: "Sua energia melhorou com o ajuste de sono. Vamos manter a caminhada e reforçar o ferro.", focus90Days: "3 caminhadas por semana e jantar mais leve.", status: "published" as const, publishedAt: iso(5), createdAt: iso(5) },
      { id: "rep-2", patientContactId: PATIENT_ONE, doctorUserId: "3e0b4c5d-6f7a-4b8c-9d2e-3f4a5b6c7d8e", title: "Rascunho interno", summary: "Ainda não publicado.", focus90Days: null, status: "draft" as const, publishedAt: null, createdAt: iso(1) },
    ],
    appointments: [
      { id: "ap-1", contactId: PATIENT_ONE, contactName: "Maria Souza", doctorUserId: "3e0b4c5d-6f7a-4b8c-9d2e-3f4a5b6c7d8e", doctorName: "Dra. Helena Médica", type: "return" as const, specialty: "Nutrição esportiva", scheduledAt: iso(-4), durationMinutes: 40, status: "scheduled" },
      { id: "ap-2", contactId: "p-0002", contactName: "João Lima", doctorUserId: "3e0b4c5d-6f7a-4b8c-9d2e-3f4a5b6c7d8e", doctorName: "Dra. Helena Médica", type: "first_visit" as const, specialty: "Nutrição esportiva", scheduledAt: iso(-1), durationMinutes: 90, status: "scheduled" },
    ],
    waitlist: [{ id: "w-1", contactId: "p-0003", contactName: "Ana Clara", specialty: "Bioimpedância", priority: 5, status: "waiting", createdAt: iso(2) }],
    anamnesis: [],
    consents: [
      { kind: "data_processing", granted: true, grantedAt: iso(40), revokedAt: null },
      { kind: "voice_ai", granted: false, grantedAt: null, revokedAt: iso(5) },
      { kind: "sensitive_data", granted: true, grantedAt: iso(40), revokedAt: null },
      { kind: "wearables", granted: false, grantedAt: null, revokedAt: null },
    ],
    checkIns: [],
    adminAlerts: [{ id: "aa-1", contactId: "p-0002", contactName: "João Lima", weekStart: iso(2), notes: "Pediu para remarcar a consulta da semana que vem.", handledAt: null }],
  };
}

export let clinicalDb: ClinicalMockState = seed();
export function resetClinicalDb(): void {
  clinicalDb = seed();
}

const DOCTORS = [
  { id: "3e0b4c5d-6f7a-4b8c-9d2e-3f4a5b6c7d8e", name: "Dra. Helena Médica", clinicalDirector: true, specialty: "physician" },
  { id: "5a2d4c6e-8b9f-4d1a-9e3b-6c7d8e9f0a1b", name: "Dr. Rafael Nutricionista", clinicalDirector: false, specialty: "nutritionist" },
  { id: "6b3e5d7f-9c0a-4e2b-8f4c-7d8e9f0a1b2c", name: "Enf. Carla Enfermeira", clinicalDirector: false, specialty: "nurse" },
  { id: "7c4f6e8a-0d1b-4f3c-9a5d-8e9f0a1b2c3d", name: "Dr. Theo Fisioterapeuta", clinicalDirector: false, specialty: "physiotherapist" },
];
const TEAM: Role[] = ["doctor", "admin", "manager", "agent"];

export function createClinicalHandlers({ url, authenticate, errorBody }: Helpers) {
  const guard = (request: Request, roles: Role[]) => {
    const user = authenticate(request);
    if (!user) return { error: HttpResponse.json(errorBody("UNAUTHORIZED", "Token ausente, inválido ou expirado"), { status: 401 }) };
    if (!roles.includes(user.role)) return { error: HttpResponse.json(errorBody("FORBIDDEN", "Perfil sem acesso a esta área do sistema"), { status: 403 }) };
    return { user };
  };
  const notFound = () => HttpResponse.json(errorBody("NOT_FOUND", "Registro não encontrado"), { status: 404 });
  const readExamFile = async (request: Request): Promise<{ error: Response } | { file: File }> => {
    if (!(request.headers.get("content-type") ?? "").toLowerCase().includes("multipart/form-data")) {
      return { error: HttpResponse.json(errorBody("BAD_REQUEST", "Envie multipart/form-data com o campo file"), { status: 400 }) };
    }
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    // Duck-type instead of `instanceof File`: Node's undici File differs from jsdom's File in tests.
    const isFile = typeof file === "object" && file !== null && typeof (file as File).arrayBuffer === "function" && typeof (file as File).name === "string";
    if (!isFile) return { error: HttpResponse.json(errorBody("BAD_REQUEST", "Campo file ausente"), { status: 400 }) };
    const upload = file as File;
    if (!EXAM_MIME_TYPES.includes(upload.type.toLowerCase())) return { error: HttpResponse.json(errorBody("UNPROCESSABLE", "Formato não suportado: envie PDF, JPG, PNG ou WEBP"), { status: 422 }) };
    if (upload.size === 0) return { error: HttpResponse.json(errorBody("UNPROCESSABLE", "Arquivo vazio"), { status: 422 }) };
    if (upload.size > EXAM_FILE_MAX_BYTES) return { error: HttpResponse.json(errorBody("PAYLOAD_TOO_LARGE", "Arquivo maior que 10 MB"), { status: 413 }) };
    return { file: upload };
  };
  const saveAttachment = async (examId: string, file: File) => {
    const id = newId();
    const meta = { id, examId, fileName: file.name, mimeType: file.type.toLowerCase(), sizeBytes: file.size, createdAt: new Date().toISOString() };
    const bytes = new Uint8Array(await file.arrayBuffer());
    examAttachmentFiles.set(id, { bytes: bytes.length ? bytes : new Uint8Array([1]), mimeType: meta.mimeType });
    const exam = clinicalDb.exams.find((e) => e.id === examId);
    exam!.attachments = [...(exam!.attachments ?? []), { id: meta.id, fileName: meta.fileName, mimeType: meta.mimeType, sizeBytes: meta.sizeBytes, createdAt: meta.createdAt }];
    return meta;
  };
  const attachmentResponse = (request: Request, roles: Role[], owns?: (examPatientId: string) => boolean) => {
    const g = guard(request, roles);
    if (g.error) return g.error;
    const id = new URL(request.url).pathname.split("/").pop() ?? "";
    const meta = clinicalDb.exams.flatMap((e) => (e.attachments ?? []).map((a) => ({ a, exam: e }))).find(({ a }) => a.id === id);
    if (!meta || (owns && !owns(meta.exam.patientContactId))) return HttpResponse.json(errorBody("NOT_FOUND", "Anexo não encontrado"), { status: 404 });
    const stored = examAttachmentFiles.get(id);
    return new HttpResponse(stored?.bytes ?? new Uint8Array(), {
      headers: {
        "content-type": meta.a.mimeType,
        "content-disposition": `inline; filename="${meta.a.fileName.replace(/["\r\n]/g, "_")}"`,
        "cache-control": "private, no-store",
      },
    });
  };

  return [
    // ------------------------------------------------------------ doctor portal
    http.get(url("/v1/clinical/patients"), ({ request }) => {
      const g = guard(request, DOCTOR);
      return g.error ?? HttpResponse.json({ items: clinicalDb.patients });
    }),
    http.get(url("/v1/clinical/patients/:pid/notes"), ({ request, params }) => {
      const g = guard(request, DOCTOR);
      return g.error ?? HttpResponse.json({ items: clinicalDb.notes.filter((n) => n.patientContactId === params.pid) });
    }),
    http.post(url("/v1/clinical/patients/:pid/notes"), async ({ request, params }) => {
      const g = guard(request, DOCTOR);
      if (g.error) return g.error;
      const body = (await request.json()) as { subjective?: string; objective?: string; assessment?: string; plan?: string; icdCodes?: string[]; privateNotes?: string };
      const invalid = (body.icdCodes ?? []).find((c) => !/^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$/i.test(c.trim()));
      if (invalid) return HttpResponse.json(errorBody("UNPROCESSABLE", `Código CID inválido: ${invalid}`), { status: 422 });
      const note = { id: newId(), patientContactId: String(params.pid), doctorUserId: g.user!.id, subjective: body.subjective ?? "", objective: body.objective ?? "", assessment: body.assessment ?? "", plan: body.plan ?? "", icdCodes: body.icdCodes ?? [], privateNotes: body.privateNotes?.trim() || null, status: "draft" as const, createdAt: new Date().toISOString(), validatedAt: null, authorName: g.user!.name, authorSpecialty: "physician" as "physician" | "nutritionist" | "nurse" };
      clinicalDb.notes.unshift(note);
      return HttpResponse.json(note, { status: 201 });
    }),
    http.post(url("/v1/clinical/notes/:id/validate"), ({ request, params }) => {
      const g = guard(request, DOCTOR);
      if (g.error) return g.error;
      const note = clinicalDb.notes.find((n) => n.id === params.id);
      if (!note) return notFound();
      if (note.status === "draft") {
        note.status = "validated";
        note.validatedAt = new Date().toISOString();
      }
      return HttpResponse.json(note);
    }),
    http.get(url("/v1/clinical/patients/:pid/measurements"), ({ request, params }) => {
      const g = guard(request, DOCTOR);
      return g.error ?? HttpResponse.json({ items: clinicalDb.measurements.filter((m) => m.patientContactId === params.pid) });
    }),
    http.post(url("/v1/clinical/patients/:pid/measurements"), async ({ request, params }) => {
      const g = guard(request, DOCTOR);
      if (g.error) return g.error;
      const body = (await request.json()) as Record<string, number | string | undefined>;
      const row = { id: newId(), patientContactId: String(params.pid), measuredAt: (body.measuredAt as string) ?? new Date().toISOString(), weightKg: (body.weightKg as number) ?? null, bodyFatPct: (body.bodyFatPct as number) ?? null, leanMassKg: (body.leanMassKg as number) ?? null, skeletalMuscleKg: (body.skeletalMuscleKg as number) ?? null, visceralFat: (body.visceralFat as number) ?? null, bmrKcal: (body.bmrKcal as number) ?? null, source: ((body.source as string) ?? "manual") as "manual" };
      clinicalDb.measurements.unshift(row);
      return HttpResponse.json(row, { status: 201 });
    }),
    http.get(url("/v1/clinical/patients/:pid/exams"), ({ request, params }) => {
      const g = guard(request, DOCTOR);
      return g.error ?? HttpResponse.json({ items: clinicalDb.exams.filter((e) => e.patientContactId === params.pid) });
    }),
    http.post(url("/v1/clinical/patients/:pid/exams"), async ({ request, params }) => {
      const g = guard(request, DOCTOR);
      if (g.error) return g.error;
      const body = (await request.json()) as { collectedAt: string; labName?: string; analytes?: { name: string; value: number; unit?: string }[] };
      const analytes = (body.analytes ?? []).map((a) => ({ id: newId(), name: a.name.toLowerCase(), label: a.name, value: a.value, unit: a.unit ?? null, status: a.value < 10 ? "below_reference" : "in_target", critical: a.value < 5 }));
      const exam = { id: newId(), patientContactId: String(params.pid), collectedAt: body.collectedAt, labName: body.labName ?? null, source: "manual" as const, status: "reviewed" as const, analytes, attachments: [] as { id: string; fileName: string; mimeType: string; sizeBytes: number; createdAt: string }[] };
      clinicalDb.exams.unshift(exam);
      return HttpResponse.json(exam, { status: 201 });
    }),
    http.get(url("/v1/clinical/patients/:pid/exam-alerts"), ({ request, params }) => {
      const g = guard(request, DOCTOR);
      if (g.error) return g.error;
      const items = clinicalDb.exams.filter((e) => e.patientContactId === params.pid).flatMap((e) => e.analytes.filter((a) => a.critical).map((a) => ({ examId: e.id, ...a })));
      return HttpResponse.json({ items });
    }),
    http.get(url("/v1/clinical/patients/:pid/prescriptions"), ({ request, params }) => {
      const g = guard(request, DOCTOR);
      return g.error ?? HttpResponse.json({ items: clinicalDb.prescriptions.filter((p) => p.patientContactId === params.pid) });
    }),
    http.post(url("/v1/clinical/patients/:pid/prescriptions"), async ({ request, params }) => {
      const g = guard(request, DOCTOR);
      if (g.error) return g.error;
      const body = (await request.json()) as { kind: "simple" | "controlled" | "compounded" | "supplement"; items: { name: string; dose?: string }[]; notes?: string };
      const severe = body.items.some((i) => /dipirona/i.test(i.name));
      const rx = { id: newId(), patientContactId: String(params.pid), doctorUserId: g.user!.id, kind: body.kind, items: body.items, notes: body.notes ?? null, status: "draft" as const, safetyAlerts: severe ? [{ code: "allergy", severity: "severe" as const, message: "Alergia registrada a dipirona", items: [body.items[0]?.name ?? ""] }] : [], overrideReason: null, signedAt: null, verificationCode: null, createdAt: new Date().toISOString() };
      clinicalDb.prescriptions.unshift(rx);
      return HttpResponse.json(rx, { status: 201 });
    }),
    http.post(url("/v1/clinical/prescriptions/:id/sign"), async ({ request, params }) => {
      const g = guard(request, DOCTOR);
      if (g.error) return g.error;
      const rx = clinicalDb.prescriptions.find((p) => p.id === params.id);
      if (!rx) return notFound();
      if (rx.status === "signed") return HttpResponse.json(errorBody("CONFLICT", "Receita já assinada"), { status: 409 });
      const body = (await request.json().catch(() => ({}))) as { overrideReason?: string };
      if (rx.safetyAlerts.some((a) => a.severity === "severe") && !body.overrideReason?.trim()) {
        return HttpResponse.json(errorBody("UNPROCESSABLE", "Receita com alerta grave de segurança: informe o motivo (overrideReason) para assinar mesmo assim"), { status: 422 });
      }
      rx.status = "signed";
      rx.signedAt = new Date().toISOString();
      rx.verificationCode = `qr-${newId().slice(0, 8)}`;
      rx.overrideReason = body.overrideReason?.trim() || null;
      return HttpResponse.json(rx);
    }),
    http.get(url("/v1/clinical/check-in-alerts"), ({ request }) => {
      const g = guard(request, DOCTOR);
      return g.error ?? HttpResponse.json({ items: clinicalDb.alerts.filter((a) => !a.handledAt) });
    }),
    http.post(url("/v1/clinical/check-in-alerts/:id/handle"), ({ request, params }) => {
      const g = guard(request, DOCTOR);
      if (g.error) return g.error;
      const alert = clinicalDb.alerts.find((a) => a.id === params.id);
      if (!alert) return notFound();
      alert.handledAt = new Date().toISOString();
      return HttpResponse.json({ id: alert.id });
    }),
    http.get(url("/v1/clinical/patients/:pid/reports"), ({ request, params }) => {
      const g = guard(request, DOCTOR);
      return g.error ?? HttpResponse.json({ items: clinicalDb.reports.filter((r) => r.patientContactId === params.pid) });
    }),
    http.post(url("/v1/clinical/patients/:pid/reports"), async ({ request, params }) => {
      const g = guard(request, DOCTOR);
      if (g.error) return g.error;
      const body = (await request.json()) as { title: string; summary: string; focus90Days?: string; publish?: boolean };
      if (body.publish && !clinicalDb.notes.some((n) => n.patientContactId === params.pid && n.status === "validated")) {
        return HttpResponse.json(errorBody("UNPROCESSABLE", "Valide o prontuário (SOAP) antes de publicar o relatório para o paciente"), { status: 422 });
      }
      const report = { id: newId(), patientContactId: String(params.pid), doctorUserId: g.user!.id, title: body.title, summary: body.summary, focus90Days: body.focus90Days ?? null, status: body.publish ? ("published" as const) : ("draft" as const), publishedAt: body.publish ? new Date().toISOString() : null, createdAt: new Date().toISOString() };
      clinicalDb.reports.unshift(report);
      return HttpResponse.json(report, { status: 201 });
    }),

    http.post(url("/v1/clinical/exams/:id/attachments"), async ({ request, params }) => {
      const g = guard(request, DOCTOR);
      if (g.error) return g.error;
      const exam = clinicalDb.exams.find((e) => e.id === params.id);
      if (!exam) return notFound();
      const upload = await readExamFile(request);
      if ("error" in upload) return upload.error;
      return HttpResponse.json(await saveAttachment(exam.id, upload.file), { status: 201 });
    }),
    http.post(url("/v1/patient/exams/:id/attachments"), async ({ request, params }) => {
      const g = guard(request, PATIENT);
      if (g.error) return g.error;
      const exam = clinicalDb.exams.find((e) => e.id === params.id && e.patientContactId === PATIENT_ONE);
      if (!exam) return notFound();
      const upload = await readExamFile(request);
      if ("error" in upload) return upload.error;
      return HttpResponse.json(await saveAttachment(exam.id, upload.file), { status: 201 });
    }),
    http.get(url("/v1/clinical/exam-attachments/:id"), ({ request }) => attachmentResponse(request, DOCTOR)),
    http.get(url("/v1/patient/exam-attachments/:id"), ({ request }) => attachmentResponse(request, PATIENT, (owner) => owner === PATIENT_ONE)),
    http.get(url("/v1/clinical/patients/:pid/timeline"), ({ request, params }) => {
      const g = guard(request, DOCTOR);
      if (g.error) return g.error;
      const pid = String(params.pid);
      const items: { id: string; type: string; at: string; title: string; detail: string; status: string | null; professional: string | null; specialty: string | null }[] = [];
      const apptLabels: Record<string, string> = { first_visit: "1ª consulta", return: "Retorno", bioimpedance: "Bioimpedância", other: "Consulta" };
      const rxLabels: Record<string, string> = { simple: "simples", controlled: "controle especial", compounded: "manipulada", supplement: "suplemento" };
      for (const a of clinicalDb.appointments.filter((x) => x.contactId === pid)) items.push({ id: a.id, type: "appointment", at: a.scheduledAt, title: apptLabels[a.type] ?? a.type, detail: [a.specialty, `${a.durationMinutes} min`].filter(Boolean).join(" · "), status: a.status, professional: a.doctorName ?? null, specialty: null });
      for (const n of clinicalDb.notes.filter((x) => x.patientContactId === pid)) items.push({ id: n.id, type: "clinical_note", at: n.createdAt, title: `Prontuário SOAP (${n.status === "validated" ? "validado" : "rascunho"})`, detail: [n.assessment, n.plan].filter(Boolean).join(" · ") || n.subjective || "—", status: n.status, professional: n.authorName ?? null, specialty: n.authorSpecialty ?? null });
      for (const m of clinicalDb.measurements.filter((x) => x.patientContactId === pid)) items.push({ id: m.id, type: "measurement", at: m.measuredAt, title: "Composição corporal", detail: [m.weightKg != null ? `${m.weightKg} kg` : null, m.bodyFatPct != null ? `${m.bodyFatPct}% gordura` : null, m.leanMassKg != null ? `${m.leanMassKg} kg massa magra` : null].filter(Boolean).join(" · ") || "—", status: m.source, professional: null, specialty: null });
      for (const e of clinicalDb.exams.filter((x) => x.patientContactId === pid)) items.push({ id: e.id, type: "exam", at: e.collectedAt, title: `Exame${e.labName ? ` · ${e.labName}` : ""}`, detail: `${e.analytes.length} analito(s)${(e.attachments ?? []).length ? ` · ${(e.attachments ?? []).length} anexo(s)` : ""} · ${e.status === "pending_review" ? "aguardando revisão" : "revisado"}`, status: e.status, professional: null, specialty: null });
      for (const p of clinicalDb.prescriptions.filter((x) => x.patientContactId === pid)) items.push({ id: p.id, type: "prescription", at: p.createdAt, title: `Receita (${rxLabels[p.kind] ?? p.kind})`, detail: p.items.map((i) => i.name).join(" · ") || "—", status: p.status, professional: null, specialty: null });
      for (const c of clinicalDb.alerts.filter((x) => x.patientContactId === pid)) items.push({ id: c.id, type: "check_in", at: c.weekStart, title: "Check-in semanal", detail: `Energia ${c.energy}/5 · Sono ${c.sleep}/5 · Estresse ${c.stress}/5 · Recuperação ${c.recovery}/5 · Adesão ${c.adherence}/5`, status: c.handledAt ? "handled" : "pending", professional: null, specialty: null });
      for (const r of clinicalDb.reports.filter((x) => x.patientContactId === pid)) items.push({ id: r.id, type: "report", at: r.publishedAt ?? r.createdAt, title: `Relatório: ${r.title}`, detail: r.summary.slice(0, 300), status: r.status, professional: null, specialty: null });
      for (const ev of clinicalDb.evolutionReadings.filter((x) => x.patientContactId === pid)) items.push({ id: ev.id, type: "evolution_ai", at: ev.createdAt, title: "Leitura de evolução por IA", detail: ev.analysis.summary, status: ev.source, professional: null, specialty: null });
      for (const a of clinicalDb.aiAnalyses.filter((x) => x.patientContactId === pid)) items.push({ id: a.id, type: "ai_analysis", at: a.createdAt, title: "Análise de IA do mapa integrado", detail: a.analysis.summary, status: a.model, professional: null, specialty: null });
      items.sort((a, b) => b.at.localeCompare(a.at));
      return HttpResponse.json({ items: items.slice(0, 300) });
    }),
    http.get(url("/v1/clinical/patients/:pid/ai-analyses"), ({ request, params }) => {
      const g = guard(request, DOCTOR);
      return g.error ?? HttpResponse.json({ items: clinicalDb.aiAnalyses.filter((a) => a.patientContactId === params.pid) });
    }),
    http.post(url("/v1/clinical/patients/:pid/ai-analysis"), async ({ request, params }) => {
      const g = guard(request, DOCTOR);
      if (g.error) return g.error;
      const body = (await request.json().catch(() => ({}))) as { focus?: string };
      const patient = clinicalDb.patients.find((p) => p.id === params.pid);
      if (!patient) return notFound();
      const now = new Date().toISOString();
      const row = {
        id: newId(),
        patientContactId: String(params.pid),
        requestedBy: g.user!.id,
        requestedSpecialty: "physician" as const,
        focus: body.focus?.trim() || "Análise geral integrada",
        promptVersion: "clinical-analysis-v1",
        model: "mock-clinical-ai",
        analysis: {
          summary: `Resumo integrado de ${patient.name}: peso em queda (74,2 → 72,5 kg), gordura corporal de 27,1% para 25,8% e ferritina ainda abaixo da meta.`,
          trends: ["Peso -1,7 kg e gordura corporal -1,3 p.p. em 28 dias", "Adesão alta; estresse elevado no último check-in"],
          alerts: [{ level: "warning" as const, text: "Ferritina 32 ng/mL abaixo da meta (50–200 ng/mL)" }],
          suggestedQuestions: ["Como está a adesão ao plano alimentar nos dias de treino?", "O sono melhorou desde o ajuste?"],
          nextSteps: ["Repetir ferritina em 8 semanas", "Reforçar estratégia de recuperação e sono"],
        },
        tokensIn: 820,
        tokensOut: 210,
        latencyMs: 1450,
        createdAt: now,
        updatedAt: now,
      };
      clinicalDb.aiAnalyses.unshift(row);
      return HttpResponse.json(row, { status: 201 });
    }),

    // ------------------------------------------------------------ patient <-> team chat + evolution readings
    http.get(url("/v1/patient/care-messages"), ({ request }) => {
      const g = guard(request, PATIENT);
      return g.error ?? HttpResponse.json({ items: clinicalDb.careMessages.filter((m) => m.patientContactId === PATIENT_ONE).map(({ id, sender, body, routedTo, createdAt }) => ({ id, sender, body, routedTo, createdAt })) });
    }),
    http.post(url("/v1/patient/care-messages"), async ({ request }) => {
      const g = guard(request, PATIENT);
      if (g.error) return g.error;
      const body = (await request.json()) as { body: string };
      const routedTo = /dor|tontura|febre|rem[eé]dio|medica|exame|falta de ar|alergia|sintoma|sangra/i.test(body.body) ? ("clinical" as const) : ("reception" as const);
      const row = { id: newId(), patientContactId: PATIENT_ONE, sender: "patient" as const, body: body.body, routedTo, createdAt: new Date().toISOString() };
      clinicalDb.careMessages.push(row);
      return HttpResponse.json({ id: row.id, sender: row.sender, body: row.body, routedTo: row.routedTo, createdAt: row.createdAt }, { status: 201 });
    }),
    http.get(url("/v1/clinical/team-chat/threads"), ({ request }) => {
      const g = guard(request, TEAM);
      if (g.error) return g.error;
      const byPatient = new Map<string, { patientContactId: string; patientName: string | null; lastAt: string; lastBody: string; lastRoutedTo: "reception" | "clinical" | null; clinicalCount: number; total: number }>();
      for (const m of clinicalDb.careMessages) {
        const t = byPatient.get(m.patientContactId) ?? { patientContactId: m.patientContactId, patientName: clinicalDb.patients.find((p) => p.id === m.patientContactId)?.name ?? null, lastAt: m.createdAt, lastBody: m.body, lastRoutedTo: m.routedTo, clinicalCount: 0, total: 0 };
        if (m.createdAt >= t.lastAt) { t.lastAt = m.createdAt; t.lastBody = m.body; t.lastRoutedTo = m.routedTo; }
        if (m.sender === "patient" && m.routedTo === "clinical") t.clinicalCount += 1;
        t.total += 1;
        byPatient.set(m.patientContactId, t);
      }
      return HttpResponse.json({ items: [...byPatient.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt)) });
    }),
    http.get(url("/v1/clinical/team-chat/threads/:pid/messages"), ({ request, params }) => {
      const g = guard(request, TEAM);
      return g.error ?? HttpResponse.json({ items: clinicalDb.careMessages.filter((m) => m.patientContactId === params.pid) });
    }),
    http.post(url("/v1/clinical/team-chat/threads/:pid/messages"), async ({ request, params }) => {
      const g = guard(request, TEAM);
      if (g.error) return g.error;
      const body = (await request.json()) as { body: string };
      const row = { id: newId(), patientContactId: String(params.pid), sender: "team" as const, senderUserId: g.user!.id, body: body.body, routedTo: null, createdAt: new Date().toISOString() };
      clinicalDb.careMessages.push(row);
      return HttpResponse.json(row, { status: 201 });
    }),
    http.post(url("/v1/clinical/team-chat/threads/:pid/ai-suggest"), ({ request, params }) => {
      const g = guard(request, TEAM);
      if (g.error) return g.error;
      const name = clinicalDb.patients.find((p) => p.id === params.pid)?.name ?? "paciente";
      return HttpResponse.json({ suggestion: `Olá, ${name}! Recebemos sua mensagem e a equipe já vai te ajudar com isso.`, followUps: ["Confirmar horário disponível"], sources: ["conversa", "mapa do paciente"], model: "mock-text-ai" });
    }),
    http.get(url("/v1/clinical/patients/:pid/evolution"), ({ request, params }) => {
      const g = guard(request, DOCTOR);
      return g.error ?? HttpResponse.json({ items: clinicalDb.evolutionReadings.filter((e) => e.patientContactId === params.pid) });
    }),
    http.post(url("/v1/clinical/patients/:pid/evolution"), ({ request, params }) => {
      const g = guard(request, DOCTOR);
      if (g.error) return g.error;
      const patient = clinicalDb.patients.find((p) => p.id === params.pid);
      if (!patient) return notFound();
      const now = new Date().toISOString();
      const row = { id: newId(), tenantId: MOCK_TENANT_ID, patientContactId: String(params.pid), source: "manual" as const, promptVersion: "evolution-reading-v1", model: "mock-clinical-ai", analysis: { summary: `Leitura de evolução gerada agora para ${patient.name}: adesão constante e exames pedindo acompanhamento.`, trends: ["Peso em queda consistente"], alerts: [{ level: "info" as const, text: "Manter plano atual" }], suggestedQuestions: ["Como está a rotina de treinos?"], nextSteps: ["Revisar exames em 8 semanas"] }, tokensIn: 610, tokensOut: 140, createdAt: now, updatedAt: now };
      clinicalDb.evolutionReadings.unshift(row);
      return HttpResponse.json(row, { status: 201 });
    }),

    // ------------------------------------------------------------ patient portal (own data only)
    http.get(url("/v1/patient/reports"), ({ request }) => {
      const g = guard(request, PATIENT);
      return g.error ?? HttpResponse.json({ items: clinicalDb.reports.filter((r) => r.patientContactId === PATIENT_ONE && r.status === "published") });
    }),
    http.get(url("/v1/patient/prescriptions"), ({ request }) => {
      const g = guard(request, PATIENT);
      return g.error ?? HttpResponse.json({ items: clinicalDb.prescriptions.filter((p) => p.patientContactId === PATIENT_ONE && p.status === "signed") });
    }),
    http.get(url("/v1/patient/measurements"), ({ request }) => {
      const g = guard(request, PATIENT);
      return g.error ?? HttpResponse.json({ items: clinicalDb.measurements.filter((m) => m.patientContactId === PATIENT_ONE) });
    }),
    http.get(url("/v1/patient/appointments"), ({ request }) => {
      const g = guard(request, PATIENT);
      return g.error ?? HttpResponse.json({ items: clinicalDb.appointments.filter((a) => a.contactId === PATIENT_ONE) });
    }),
    http.get(url("/v1/patient/exams"), ({ request }) => {
      const g = guard(request, PATIENT);
      return g.error ?? HttpResponse.json({ items: clinicalDb.exams.filter((e) => e.patientContactId === PATIENT_ONE).map((e) => ({ id: e.id, collectedAt: e.collectedAt, labName: e.labName, source: e.source, status: e.status, createdAt: e.collectedAt, attachments: e.attachments ?? [] })) });
    }),
    http.post(url("/v1/patient/exams"), async ({ request }) => {
      const g = guard(request, PATIENT);
      if (g.error) return g.error;
      const body = (await request.json()) as { collectedAt?: string; labName?: string };
      const row = { id: newId(), patientContactId: PATIENT_ONE, collectedAt: body.collectedAt ?? new Date().toISOString(), labName: body.labName ?? null, source: "patient_upload" as const, status: "pending_review" as const, analytes: [] };
      clinicalDb.exams.unshift(row);
      return HttpResponse.json({ id: row.id, collectedAt: row.collectedAt, labName: row.labName, source: row.source, status: row.status, createdAt: row.collectedAt }, { status: 201 });
    }),
    http.get(url("/v1/patient/check-ins"), ({ request }) => {
      const g = guard(request, PATIENT);
      return g.error ?? HttpResponse.json({ items: clinicalDb.checkIns });
    }),
    http.post(url("/v1/patient/check-ins"), async ({ request }) => {
      const g = guard(request, PATIENT);
      if (g.error) return g.error;
      const body = (await request.json()) as { energy: number; sleep: number; stress: number; recovery: number; adherence: number; notes?: string };
      const clinical = body.energy <= 2 || body.recovery <= 2 || body.adherence <= 2 || body.stress >= 5;
      const admin = !clinical && /agendar|remarcar|reagendar|horario|horário|pagamento|pix/i.test(body.notes ?? "");
      const alertLevel = clinical ? "clinical" : admin ? "administrative" : "none";
      const escalatedTo = clinical ? "doctor" : admin ? "reception" : "none";
      const row = { id: newId(), weekStart: new Date().toISOString(), energy: body.energy, alertLevel, createdAt: new Date().toISOString() };
      clinicalDb.checkIns.unshift(row);
      if (clinical) clinicalDb.alerts.unshift({ id: newId(), patientContactId: PATIENT_ONE, contactName: "Maria Souza", weekStart: row.weekStart, energy: body.energy, sleep: body.sleep, stress: body.stress, recovery: body.recovery, adherence: body.adherence, notes: body.notes ?? null, handledAt: null });
      if (admin) clinicalDb.adminAlerts.unshift({ id: newId(), contactId: PATIENT_ONE, contactName: "Maria Souza", weekStart: row.weekStart, notes: body.notes ?? null, handledAt: null });
      const evNow = new Date().toISOString();
      clinicalDb.evolutionReadings.unshift({ id: newId(), tenantId: MOCK_TENANT_ID, patientContactId: PATIENT_ONE, source: "check_in", promptVersion: "evolution-reading-v1", model: "mock-clinical-ai", analysis: { summary: "Nova leitura de evolução após o check-in: atenção à energia e recuperação.", trends: ["Energia e recuperação em queda no check-in mais recente"], alerts: [{ level: "warning", text: "Sinais de baixa recuperação no check-in" }], suggestedQuestions: ["O que mudou na rotina nesta semana?"], nextSteps: ["Reavaliar sono e recuperação na próxima consulta"] }, tokensIn: 640, tokensOut: 150, createdAt: evNow, updatedAt: evNow });
      return HttpResponse.json({ id: row.id, weekStart: row.weekStart, alertLevel, escalatedTo }, { status: 201 });
    }),
    http.get(url("/v1/patient/consents"), ({ request }) => {
      const g = guard(request, PATIENT);
      return g.error ?? HttpResponse.json({ items: clinicalDb.consents });
    }),
    http.put(url("/v1/patient/consents/:kind"), async ({ request, params }) => {
      const g = guard(request, PATIENT);
      if (g.error) return g.error;
      const body = (await request.json()) as { granted: boolean };
      const row = clinicalDb.consents.find((c) => c.kind === params.kind) ?? { kind: String(params.kind), granted: false, grantedAt: null, revokedAt: null };
      row.granted = body.granted;
      if (body.granted) {
        row.grantedAt = new Date().toISOString();
        row.revokedAt = null;
      } else row.revokedAt = new Date().toISOString();
      if (!clinicalDb.consents.includes(row)) clinicalDb.consents.push(row);
      return HttpResponse.json(row);
    }),

    // ------------------------------------------------------------ reception / management
    http.get(url("/v1/clinical/team"), ({ request }) => {
      const g = guard(request, DOCTOR);
      return g.error ?? HttpResponse.json({ items: DOCTORS });
    }),
    http.get(url("/v1/contacts"), ({ request }) => {
      const g = guard(request, CONTACTS);
      if (g.error) return g.error;
      const q = (new URL(request.url).searchParams.get("q") ?? "").trim().toLowerCase();
      const items = clinicalDb.patients
        .map((p, i) => ({
          id: p.id,
          name: p.name,
          phoneE164: p.phoneE164 ?? `+55119999900${i}`,
          email: p.email ?? null,
          city: null,
          tags: [] as string[],
          consentContact: true,
          consentSource: "manual" as const,
          legalBasis: null,
          optedOut: false,
          optedOutAt: null,
          createdAt: p.createdAt ?? iso(40),
          updatedAt: p.createdAt ?? iso(40),
        }))
        .filter((p) => !q || (p.name ?? "").toLowerCase().includes(q) || p.phoneE164.toLowerCase().includes(q) || (p.email ?? "").toLowerCase().includes(q))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return HttpResponse.json({ items, total: items.length });
    }),
    http.post(url("/v1/contacts"), async ({ request }) => {
      const g = guard(request, CONTACTS);
      if (g.error) return g.error;
      const body = (await request.json()) as { name?: string; phone?: string; email?: string };
      const phone = body.phone?.trim() ?? "";
      if (!body.name?.trim() || phone.length < 8) return HttpResponse.json(errorBody("BAD_REQUEST", "Nome e telefone são obrigatórios"), { status: 400 });
      if (body.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) return HttpResponse.json(errorBody("VALIDATION_ERROR", "E-mail inválido"), { status: 400 });
      if (clinicalDb.patients.some((p) => (p.phoneE164 ?? "") === phone)) {
        return HttpResponse.json(errorBody("CONFLICT", "Já existe um contato com este telefone"), { status: 409 });
      }
      const now = new Date().toISOString();
      const row = { id: newId(), name: body.name.trim(), phoneE164: phone, email: body.email?.trim().toLowerCase() || null, createdAt: now };
      clinicalDb.patients.push(row);
      const contact = { id: row.id, name: row.name, phoneE164: row.phoneE164, email: row.email, city: null, tags: [] as string[], consentContact: true, consentSource: "manual" as const, legalBasis: null, optedOut: false, optedOutAt: null, createdAt: now, updatedAt: now };
      const opportunity = { id: newId(), contactId: row.id, stage: "NEW" as const, score: 0, estimatedValue: null, ownerType: "ai" as const, ownerUserId: null, lostReason: null, stageChangedAt: now, createdAt: now, updatedAt: now };
      return HttpResponse.json({ contact, opportunity }, { status: 201 });
    }),
    http.get(url("/v1/doctors"), ({ request }) => {
      const g = guard(request, RECEPTION);
      return g.error ?? HttpResponse.json({ items: DOCTORS });
    }),
    http.get(url("/v1/appointments"), ({ request }) => {
      const g = guard(request, RECEPTION);
      return g.error ?? HttpResponse.json({ items: [...clinicalDb.appointments].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)) });
    }),
    http.post(url("/v1/appointments"), async ({ request }) => {
      const g = guard(request, RECEPTION);
      if (g.error) return g.error;
      const body = (await request.json()) as { contactId: string; doctorUserId?: string; type: keyof typeof DURATIONS; specialty?: string; scheduledAt: string };
      const patient = clinicalDb.patients.find((p) => p.id === body.contactId);
      if (!patient) return HttpResponse.json(errorBody("NOT_FOUND", "Contato não encontrado"), { status: 404 });
      const row = { id: newId(), contactId: body.contactId, contactName: patient.name, doctorUserId: body.doctorUserId ?? null, doctorName: DOCTORS.find((d) => d.id === body.doctorUserId)?.name ?? null, type: body.type, specialty: body.specialty ?? null, scheduledAt: body.scheduledAt, durationMinutes: DURATIONS[body.type], status: "scheduled" };
      clinicalDb.appointments.push(row);
      return HttpResponse.json(row, { status: 201 });
    }),
    http.patch(url("/v1/appointments/:id"), async ({ request, params }) => {
      const g = guard(request, RECEPTION);
      if (g.error) return g.error;
      const row = clinicalDb.appointments.find((a) => a.id === params.id);
      if (!row) return notFound();
      Object.assign(row, (await request.json()) as Record<string, unknown>);
      return HttpResponse.json(row);
    }),
    http.get(url("/v1/waitlist"), ({ request }) => {
      const g = guard(request, RECEPTION);
      return g.error ?? HttpResponse.json({ items: clinicalDb.waitlist.filter((w) => w.status === "waiting") });
    }),
    http.post(url("/v1/waitlist"), async ({ request }) => {
      const g = guard(request, RECEPTION);
      if (g.error) return g.error;
      const body = (await request.json()) as { contactId: string; specialty?: string; priority?: number };
      const patient = clinicalDb.patients.find((p) => p.id === body.contactId);
      if (!patient) return HttpResponse.json(errorBody("NOT_FOUND", "Contato não encontrado"), { status: 404 });
      const row = { id: newId(), contactId: body.contactId, contactName: patient.name, specialty: body.specialty ?? null, priority: body.priority ?? 0, status: "waiting", createdAt: new Date().toISOString() };
      clinicalDb.waitlist.push(row);
      return HttpResponse.json(row, { status: 201 });
    }),
    http.patch(url("/v1/waitlist/:id"), async ({ request, params }) => {
      const g = guard(request, RECEPTION);
      if (g.error) return g.error;
      const row = clinicalDb.waitlist.find((w) => w.id === params.id);
      if (!row) return notFound();
      Object.assign(row, (await request.json()) as Record<string, unknown>);
      return HttpResponse.json(row);
    }),
    http.post(url("/v1/anamnesis"), async ({ request }) => {
      const g = guard(request, RECEPTION);
      if (g.error) return g.error;
      const body = (await request.json()) as { contactId: string; appointmentId?: string };
      const patient = clinicalDb.patients.find((p) => p.id === body.contactId);
      if (!patient) return HttpResponse.json(errorBody("NOT_FOUND", "Contato não encontrado"), { status: 404 });
      const row = { id: newId(), contactId: body.contactId, appointmentId: body.appointmentId ?? null, token: newId(), status: "pending" as const, sentAt: new Date().toISOString(), filledAt: null };
      clinicalDb.anamnesis.unshift(row);
      return HttpResponse.json({ ...row, path: `/anamnese/${row.token}` }, { status: 201 });
    }),
    http.get(url("/v1/anamnesis"), ({ request }) => {
      const g = guard(request, RECEPTION);
      return g.error ?? HttpResponse.json({ items: clinicalDb.anamnesis.map(({ id, contactId, appointmentId, status, sentAt, filledAt }) => ({ id, contactId, appointmentId, status, sentAt, filledAt })) });
    }),
    http.get(url("/v1/check-in-alerts"), ({ request }) => {
      const g = guard(request, RECEPTION);
      return g.error ?? HttpResponse.json({ items: clinicalDb.adminAlerts.filter((a) => !a.handledAt) });
    }),
    http.post(url("/v1/check-in-alerts/:id/handle"), ({ request, params }) => {
      const g = guard(request, RECEPTION);
      if (g.error) return g.error;
      const row = clinicalDb.adminAlerts.find((a) => a.id === params.id);
      if (!row) return notFound();
      row.handledAt = new Date().toISOString();
      return HttpResponse.json({ id: row.id });
    }),
  ];
}
