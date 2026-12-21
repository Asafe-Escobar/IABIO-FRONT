import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import QRCode from "qrcode";
import { describe, expect, it, vi } from "vitest";

import { ClinicalPage } from "@/features/clinical/clinical-page";
import { PatientPortalPage } from "@/features/patient/patient-page";
import { onUnauthorized } from "@/lib/api";
import { clinicalDb } from "@/mocks/clinical";
import { server } from "@/mocks/node";
import { renderWithProviders, signIn } from "@/test/utils";

const nav = vi.hoisted(() => ({ pathname: "/clinical" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => nav.pathname,
  useParams: () => ({}),
}));
vi.mock("qrcode", () => ({ default: { toDataURL: vi.fn(async () => "data:image/png;base64,PHASE2QR") } }));

function printArea(): HTMLElement {
  const area = document.getElementById("print-area");
  if (!area) throw new Error("print area was not rendered");
  return area;
}

async function openClinical() {
  signIn("doctor");
  nav.pathname = "/clinical";
  renderWithProviders(<ClinicalPage />);
  await screen.findByRole("heading", { name: "Maria Souza", level: 2 });
  return userEvent.setup();
}

describe("exam AI vision extraction", () => {
  it("previews extracted analytes, discards a preview and applies analytes to a fresh pending exam", async () => {
    clinicalDb.exams.unshift({
      id: "e-ai",
      patientContactId: "p-0001",
      collectedAt: new Date().toISOString(),
      labName: "Lab IA",
      source: "manual",
      status: "pending_review",
      analytes: [],
      attachments: [{ id: "att-ai", fileName: "hemograma-ia.pdf", mimeType: "application/pdf", sizeBytes: 12, createdAt: new Date().toISOString() }],
    });
    const user = await openClinical();
    await user.click(screen.getByRole("tab", { name: "Exames" }));
    const aiCard = () => screen.getByText(/^Lab IA ·/).closest("article")!;
    const aiButton = await within(aiCard()).findByRole("button", { name: "Ler com IA" });

    // preview only (does not change the exam yet)
    await user.click(aiButton);
    const preview = (await within(aiCard()).findByText("Prévia da extração por IA")).closest("section")!;
    expect(within(preview).getByText("Ferritina")).toBeInTheDocument();
    expect(within(preview).getByText("45 ng/mL")).toBeInTheDocument();
    expect(within(preview).getByText("15–150")).toBeInTheDocument();
    expect(within(preview).getByText("50–200")).toBeInTheDocument();
    expect(within(preview).getByText("92%")).toBeInTheDocument();
    expect(within(preview).getByText("Vitamina D")).toBeInTheDocument();
    expect(within(preview).getByText("35 ng/mL")).toBeInTheDocument();
    expect(within(preview).getByText("88%")).toBeInTheDocument();
    expect(within(preview).getByText(/Extração simulada de teste/)).toBeInTheDocument();
    expect(within(preview).getByText("2 analito(s) encontrado(s) no anexo. Revise os valores e faixas antes de aplicar ao exame.")).toBeInTheDocument();
    expect(clinicalDb.exams.find((e) => e.id === "e-ai")!.analytes).toHaveLength(0);

    // discard clears the preview without changing the exam
    await user.click(within(preview).getByRole("button", { name: "Descartar" }));
    expect(within(aiCard()).queryByText("Prévia da extração por IA")).not.toBeInTheDocument();
    expect(clinicalDb.exams.find((e) => e.id === "e-ai")!.analytes).toHaveLength(0);

    // extract again and apply (calls the endpoint again with attachmentId + apply: true)
    await user.click(within(aiCard()).getByRole("button", { name: "Ler com IA" }));
    const previewAgain = (await within(aiCard()).findByText("Prévia da extração por IA")).closest("section")!;
    await user.click(within(previewAgain).getByRole("button", { name: "Aplicar ao exame" }));
    await waitFor(() => expect(clinicalDb.exams.find((e) => e.id === "e-ai")!.analytes).toHaveLength(2));
    const exam = clinicalDb.exams.find((e) => e.id === "e-ai")!;
    expect(exam.analytes[0]).toMatchObject({ name: "ferritina", label: "Ferritina", value: 45, unit: "ng/mL", status: "below_target" });
    expect(exam.status).toBe("reviewed");
    await waitFor(() => expect(within(aiCard()).queryByText("Prévia da extração por IA")).not.toBeInTheDocument());
    expect(await within(aiCard()).findByText("45 ng/mL")).toBeInTheDocument();
  });

  it("handles 409 (exam already has analytes) on apply with a friendly state and refreshes the exams", async () => {
    const user = await openClinical();
    await user.click(screen.getByRole("tab", { name: "Exames" }));
    await screen.findByRole("button", { name: "hemograma.pdf" });
    const examCard = () => screen.getByText(/^Lab Central ·/).closest("article")!;

    // seeded exam e-1 is already reviewed and has analytes → preview works, apply returns 409
    await user.click(within(examCard()).getByRole("button", { name: "Ler com IA" }));
    const preview = (await within(examCard()).findByText("Prévia da extração por IA")).closest("section")!;
    // simulate a concurrent change in the exam while the preview is open
    clinicalDb.exams.find((e) => e.id === "e-1")!.analytes.push({ id: "a-new", name: "marcador", label: "Marcador", value: 99, unit: "ng/mL", status: "in_target", critical: false });
    await user.click(within(preview).getByRole("button", { name: "Aplicar ao exame" }));

    expect(await within(examCard()).findByText("Não foi possível aplicar a extração ao exame")).toBeInTheDocument();
    expect(within(examCard()).getByText("Exame já possui analitos; descarte a extração ou use um exame novo")).toBeInTheDocument();
    expect(within(examCard()).queryByText("Prévia da extração por IA")).not.toBeInTheDocument();
    // exams were refreshed after the error, so the new analyte is visible
    expect(await within(examCard()).findByText("99 ng/mL")).toBeInTheDocument();
    expect(clinicalDb.exams.find((e) => e.id === "e-1")!.analytes).toHaveLength(3);
  });

  it("disables Aplicar ao exame when the AI preview extracts zero analytes", async () => {
    clinicalDb.exams.unshift({
      id: "e-empty",
      patientContactId: "p-0001",
      collectedAt: new Date().toISOString(),
      labName: "Lab Vazio",
      source: "manual",
      status: "pending_review",
      analytes: [],
      attachments: [{ id: "att-empty", fileName: "laudo-vazio.pdf", mimeType: "application/pdf", sizeBytes: 10, createdAt: new Date().toISOString() }],
    });
    const user = await openClinical();
    await user.click(screen.getByRole("tab", { name: "Exames" }));
    const emptyCard = () => screen.getByText(/^Lab Vazio ·/).closest("article")!;
    await user.click(await within(emptyCard()).findByRole("button", { name: "Ler com IA" }));

    const preview = (await within(emptyCard()).findByText("Prévia da extração por IA")).closest("section")!;
    expect(within(preview).getByText("Nenhum analito reconhecido neste anexo.")).toBeInTheDocument();
    expect(within(preview).getByRole("button", { name: "Aplicar ao exame" })).toBeDisabled();
    expect(within(preview).getByRole("button", { name: "Descartar" })).toBeEnabled();
    const exam = clinicalDb.exams.find((e) => e.id === "e-empty")!;
    expect(exam.analytes).toHaveLength(0);
    expect(exam.status).toBe("pending_review");
  });

  it("handles 422 (no extracted analytes) on apply with a friendly state", async () => {
    server.use(
      http.post("http://api.test/v1/clinical/exams/:examId/ai-extract", async ({ request }) => {
        const body = (await request.json().catch(() => ({}))) as { apply?: boolean };
        if (body?.apply) {
          return HttpResponse.json({ error: { code: "UNPROCESSABLE", message: "Nenhum analito extraído", requestId: "e-422" } }, { status: 422 });
        }
        return HttpResponse.json({
          analytes: [{ name: "ferritina", label: "Ferritina", value: 45, unit: "ng/mL", referenceMin: 15, referenceMax: 150, targetMin: 50, targetMax: 200, confidence: 0.92 }],
          notes: null,
          attachmentId: "att-1",
          applied: false,
        });
      }),
    );
    const user = await openClinical();
    await user.click(screen.getByRole("tab", { name: "Exames" }));
    await screen.findByRole("button", { name: "Ler com IA" });
    await user.click(screen.getByRole("button", { name: "Ler com IA" }));
    const preview = (await screen.findByText("Prévia da extração por IA")).closest("section")!;
    const applyButton = within(preview).getByRole("button", { name: "Aplicar ao exame" });
    expect(applyButton).toBeEnabled();
    await user.click(applyButton);

    expect(await screen.findByText("Não foi possível aplicar a extração ao exame")).toBeInTheDocument();
    expect(screen.getByText("Nenhum analito extraído")).toBeInTheDocument();
    expect(screen.queryByText("Prévia da extração por IA")).not.toBeInTheDocument();
  });

  it("shows friendly errors for 422 (no attachment) and 503 (AI unavailable)", async () => {
    signIn("doctor");
    nav.pathname = "/clinical";
    renderWithProviders(<ClinicalPage />);
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Maria Souza", level: 2 });
    await user.click(screen.getByRole("tab", { name: "Exames" }));
    await screen.findByRole("button", { name: "Ler com IA" });

    server.use(
      http.post("http://api.test/v1/clinical/exams/:examId/ai-extract", () =>
        HttpResponse.json({ error: { code: "UNPROCESSABLE", message: "Exame sem anexo para extração por IA", requestId: "e-422" } }, { status: 422 }),
      ),
    );
    await user.click(screen.getByRole("button", { name: "Ler com IA" }));
    expect(await screen.findByText("Não foi possível ler o exame com IA")).toBeInTheDocument();
    expect(screen.getByText("Exame sem anexo para extração por IA")).toBeInTheDocument();

    server.use(
      http.post("http://api.test/v1/clinical/exams/:examId/ai-extract", () =>
        HttpResponse.json(
          {
            error: {
              code: "SERVICE_UNAVAILABLE",
              message: "Não foi possível extrair os dados do exame com IA agora. Verifique a configuração de IA em Configuração > Conectores.",
              requestId: "e-503",
            },
          },
          { status: 503 },
        ),
      ),
    );
    await user.click(screen.getByRole("button", { name: "Ler com IA" }));
    expect(await screen.findByText(/Não foi possível extrair os dados do exame com IA agora/)).toBeInTheDocument();
    expect(screen.queryByText("Prévia da extração por IA")).not.toBeInTheDocument();
  });
});

describe("SOAP voice scribe", () => {
  it("transcribes an uploaded audio file and fills the Subjetivo only when asked (never saves automatically)", async () => {
    const user = await openClinical();
    await user.click(screen.getByRole("tab", { name: "Prontuário SOAP" }));
    await screen.findByText("Cansaço à tarde e sono ruim.");
    expect(screen.getByText("Escriba por voz")).toBeInTheDocument();
    expect(screen.getByText(/Gravação pelo microfone não está disponível neste navegador/)).toBeInTheDocument();
    const notesBefore = clinicalDb.notes.length;

    await user.upload(screen.getByLabelText("Anexar arquivo de áudio"), new File(["RIFFfake-wav"], "ditado.wav", { type: "audio/wav" }));
    const transcription = "Paciente relata dor de cabeça há dois dias, sem febre. Sono irregular e pouca ingestão de água.";
    expect(await screen.findByText(transcription)).toBeInTheDocument();
    expect(screen.getByLabelText("Subjetivo")).toHaveValue("");
    expect(clinicalDb.notes).toHaveLength(notesBefore);

    await user.click(screen.getByRole("button", { name: "Usar no Subjetivo" }));
    expect(screen.getByLabelText("Subjetivo")).toHaveValue(transcription);
    // filling the textarea does not save a note by itself
    expect(clinicalDb.notes).toHaveLength(notesBefore);
  });

  it("records audio with MediaRecorder when supported and transcribes it", async () => {
    const fakeTrack = { stop: vi.fn() };
    const fakeStream = { getTracks: () => [fakeTrack] };
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: vi.fn(async () => fakeStream) } });
    class FakeMediaRecorder {
      static isTypeSupported = () => true;
      state = "inactive";
      mimeType = "audio/webm";
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob(["webm-bytes"], { type: "audio/webm" }) });
        this.onstop?.();
      }
    }
    vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
    const user = await openClinical();
    await user.click(screen.getByRole("tab", { name: "Prontuário SOAP" }));
    await screen.findByText("Cansaço à tarde e sono ruim.");

    await user.click(await screen.findByRole("button", { name: "Gravar áudio" }));
    expect(await screen.findByText(/Gravando…/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Parar gravação" }));
    expect(await screen.findByText(/Paciente relata dor de cabeça há dois dias/)).toBeInTheDocument();
    expect(fakeTrack.stop).toHaveBeenCalled();

    vi.unstubAllGlobals();
    delete (navigator as unknown as { mediaDevices?: unknown }).mediaDevices;
  });

  it("stops the microphone tracks when recorder startup fails", async () => {
    const fakeTrack = { stop: vi.fn() };
    const fakeStream = { getTracks: () => [fakeTrack] };
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: vi.fn(async () => fakeStream) } });
    class BrokenMediaRecorder {
      start() {
        throw new Error("recorder start failed");
      }
    }
    vi.stubGlobal("MediaRecorder", BrokenMediaRecorder);
    const user = await openClinical();
    await user.click(screen.getByRole("tab", { name: "Prontuário SOAP" }));
    await screen.findByText("Cansaço à tarde e sono ruim.");

    await user.click(await screen.findByRole("button", { name: "Gravar áudio" }));
    expect(await screen.findByText(/Não foi possível acessar o microfone/)).toBeInTheDocument();
    expect(fakeTrack.stop).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Gravando…/)).not.toBeInTheDocument();

    vi.unstubAllGlobals();
    delete (navigator as unknown as { mediaDevices?: unknown }).mediaDevices;
  });

  it("ends the session (notifies unauthorized listeners) when transcribe returns 401", async () => {
    const unauthorized = vi.fn();
    const unsubscribe = onUnauthorized(unauthorized);
    server.use(
      http.post("http://api.test/v1/clinical/patients/:pid/transcribe", () =>
        HttpResponse.json({ error: { code: "UNAUTHORIZED", message: "Token expirado", requestId: "t-401" } }, { status: 401 }),
      ),
    );
    try {
      const user = await openClinical();
      await user.click(screen.getByRole("tab", { name: "Prontuário SOAP" }));
      await screen.findByText("Cansaço à tarde e sono ruim.");
      await user.upload(screen.getByLabelText("Anexar arquivo de áudio"), new File(["RIFFfake-wav"], "ditado.wav", { type: "audio/wav" }));
      await waitFor(() => expect(unauthorized).toHaveBeenCalledTimes(1));
    } finally {
      unsubscribe();
    }
  });

  it("shows a friendly error for unsupported audio and provider failure (503)", async () => {
    const user = await openClinical();
    await user.click(screen.getByRole("tab", { name: "Prontuário SOAP" }));
    await screen.findByText("Cansaço à tarde e sono ruim.");

    fireEvent.change(screen.getByLabelText("Anexar arquivo de áudio"), { target: { files: [new File(["texto"], "nota.txt", { type: "text/plain" })] } });
    expect(await screen.findByText("Não foi possível transcrever o áudio")).toBeInTheDocument();
    expect(screen.getByText("Formato de áudio não suportado: envie WEBM, OGG, MP3, M4A ou WAV")).toBeInTheDocument();

    server.use(
      http.post("http://api.test/v1/clinical/patients/:pid/transcribe", () =>
        HttpResponse.json(
          {
            error: {
              code: "SERVICE_UNAVAILABLE",
              message: "Não foi possível transcrever o áudio agora. Verifique o conector de transcrição em Configuração > Conectores.",
              requestId: "t-503",
            },
          },
          { status: 503 },
        ),
      ),
    );
    fireEvent.change(screen.getByLabelText("Anexar arquivo de áudio"), { target: { files: [new File(["OGGfake"], "ditado.ogg", { type: "audio/ogg" })] } });
    expect(await screen.findByText(/Verifique o conector de transcrição/)).toBeInTheDocument();
  });
});

describe("patient portal documents", () => {
  it("lists issued documents and prints one with structured body and verification QR", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    signIn("patient");
    nav.pathname = "/portal";
    renderWithProviders(<PatientPortalPage />);
    const user = userEvent.setup();

    expect(await screen.findByRole("heading", { name: "Meus documentos" })).toBeInTheDocument();
    const codeEl = await screen.findByText("doc-demo-code-0001");
    const card = codeEl.closest("article")!;
    expect(within(card).getAllByText("Declaração de comparecimento").length).toBeGreaterThan(0);
    expect(within(card).getByText(/Dra\. Helena Médica · Médico\(a\)/)).toBeInTheDocument();

    await user.click(within(card).getByRole("button", { name: "Imprimir / Salvar PDF" }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    const area = printArea();
    expect(within(area).getByText("Minha Clínica")).toBeInTheDocument();
    expect(within(area).getByText("Paulo Paciente")).toBeInTheDocument();
    expect(within(area).getAllByText("Declaração de comparecimento").length).toBeGreaterThan(0);
    expect(within(area).getByText("Declaro que Maria Souza compareceu à consulta nesta unidade.")).toBeInTheDocument();
    expect(within(area).getByText("Apresentação ao empregador")).toBeInTheDocument();
    expect(within(area).getByText("doc-demo-code-0001")).toBeInTheDocument();
    expect(within(area).getAllByText(new RegExp(`/verificar-documento/doc-demo-code-0001`)).length).toBeGreaterThan(0);
    expect(within(area).getByRole("img", { name: "QR code de verificação do documento doc-demo-code-0001" })).toHaveAttribute("src", "data:image/png;base64,PHASE2QR");
    expect(vi.mocked(QRCode.toDataURL)).toHaveBeenCalledWith(expect.stringContaining("/verificar-documento/doc-demo-code-0001"), expect.any(Object));
    print.mockRestore();
  });

  it("renders and prints all five clinical document kinds with their structured fields", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    const base = { patientContactId: "p-0001", doctorUserId: "3e0b4c5d-6f7a-4b8c-9d2e-3f4a5b6c7d8e", status: "issued" as const, issuedAt: new Date().toISOString(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    clinicalDb.clinicalDocuments.push(
      { ...base, id: "doc-cert", kind: "medical_certificate", title: "Atestado de afastamento", body: { days: 3, cid: "E88.8", text: "Afastamento por 3 dias." }, verificationCode: "code-cert" },
      { ...base, id: "doc-ref", kind: "referral", title: "Encaminhamento cardiológico", body: { specialty: "Cardiologia", priority: "priority", reason: "Avaliação cardiológica", cid: "I10" }, verificationCode: "code-ref" },
      { ...base, id: "doc-report", kind: "medical_report", title: "Laudo clínico", body: { summary: "Resumo do laudo", findings: "Achados clínicos", conclusion: "Conclusão do laudo" }, verificationCode: "code-report" },
      { ...base, id: "doc-exam", kind: "exam_request", title: "Pedido de exames", body: { exams: ["Hemograma completo", { name: "Ferritina", notes: "jejum" }], reason: "Investigação", instructions: "Jejum de 8 horas" }, verificationCode: "code-exam" },
    );
    signIn("patient");
    nav.pathname = "/portal";
    renderWithProviders(<PatientPortalPage />);
    const user = userEvent.setup();

    await screen.findByRole("heading", { name: "Meus documentos" });
    expect(await screen.findByText("Atestado médico")).toBeInTheDocument();
    expect(screen.getAllByText("Encaminhamento").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Laudo médico").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Solicitação de exames").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Declaração de comparecimento").length).toBeGreaterThan(0);

    const examCard = (await screen.findByText("code-exam")).closest("article")!;
    await user.click(within(examCard).getByRole("button", { name: "Imprimir / Salvar PDF" }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    const area = printArea();
    expect(within(area).getAllByText("Solicitação de exames").length).toBeGreaterThan(0);
    expect(within(area).getByText("Pedido de exames")).toBeInTheDocument();
    expect(within(area).getByText("Exames solicitados")).toBeInTheDocument();
    expect(within(area).getByText("Hemograma completo; Ferritina (jejum)")).toBeInTheDocument();
    expect(within(area).getByText("Motivo")).toBeInTheDocument();
    expect(within(area).getByText("Investigação")).toBeInTheDocument();
    expect(within(area).getByText("Orientações")).toBeInTheDocument();
    expect(within(area).getByText("Jejum de 8 horas")).toBeInTheDocument();
    expect(within(area).getByRole("img", { name: "QR code de verificação do documento code-exam" })).toBeInTheDocument();
    print.mockRestore();
  });

  it("renders documents with null specialty without showing null/undefined in the card or print", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    clinicalDb.clinicalDocuments.push({
      id: "doc-nospec",
      patientContactId: "p-0001",
      doctorUserId: "admin-without-specialty",
      kind: "attendance_declaration",
      title: "Declaração sem especialidade",
      body: { text: "Comparecimento confirmado." },
      status: "issued",
      issuedAt: new Date().toISOString(),
      verificationCode: "code-nospec",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    signIn("patient");
    nav.pathname = "/portal";
    renderWithProviders(<PatientPortalPage />);
    const user = userEvent.setup();

    const card = (await screen.findByText("code-nospec")).closest("article")!;
    expect(within(card).getByText("Equipe clínica")).toBeInTheDocument();
    expect(card.textContent).not.toMatch(/null|undefined/);

    await user.click(within(card).getByRole("button", { name: "Imprimir / Salvar PDF" }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    const area = printArea();
    expect(within(area).getByText(/Profissional: Equipe clínica/)).toBeInTheDocument();
    expect(within(area).getByText("Comparecimento confirmado.")).toBeInTheDocument();
    expect(area.textContent).not.toMatch(/null|undefined/);
    print.mockRestore();
  });

  it("shows an empty state when the patient has no issued documents", async () => {
    clinicalDb.clinicalDocuments = [];
    signIn("patient");
    nav.pathname = "/portal";
    renderWithProviders(<PatientPortalPage />);
    expect(await screen.findByText("Nenhum documento emitido ainda")).toBeInTheDocument();
  });
});
