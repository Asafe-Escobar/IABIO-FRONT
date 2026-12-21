import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import QRCode from "qrcode";
import { describe, expect, it, vi } from "vitest";

import { ClinicalPage } from "@/features/clinical/clinical-page";
import { PatientPortalPage } from "@/features/patient/patient-page";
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
  it("previews extracted analytes, discards a preview and applies analytes to the exam", async () => {
    const user = await openClinical();
    await user.click(screen.getByRole("tab", { name: "Exames" }));
    expect(await screen.findByRole("button", { name: "hemograma.pdf" })).toBeInTheDocument();
    const aiButton = screen.getByRole("button", { name: "Ler com IA" });

    // preview only (does not change the exam yet)
    const before = clinicalDb.exams.find((e) => e.id === "e-1")!.analytes.length;
    await user.click(aiButton);
    const preview = (await screen.findByText("Prévia da extração por IA")).closest("section")!;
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
    expect(clinicalDb.exams.find((e) => e.id === "e-1")!.analytes).toHaveLength(before);

    // discard clears the preview without changing the exam
    await user.click(within(preview).getByRole("button", { name: "Descartar" }));
    expect(screen.queryByText("Prévia da extração por IA")).not.toBeInTheDocument();
    expect(clinicalDb.exams.find((e) => e.id === "e-1")!.analytes).toHaveLength(before);

    // extract again and apply (calls the endpoint again with attachmentId + apply: true)
    await user.click(screen.getByRole("button", { name: "Ler com IA" }));
    const previewAgain = (await screen.findByText("Prévia da extração por IA")).closest("section")!;
    await user.click(within(previewAgain).getByRole("button", { name: "Aplicar ao exame" }));
    await waitFor(() => expect(clinicalDb.exams.find((e) => e.id === "e-1")!.analytes).toHaveLength(before + 2));
    const exam = clinicalDb.exams.find((e) => e.id === "e-1")!;
    expect(exam.analytes[before]).toMatchObject({ name: "ferritina", label: "Ferritina", value: 45, unit: "ng/mL", status: "below_target" });
    expect(exam.status).toBe("reviewed");
    await waitFor(() => expect(screen.queryByText("Prévia da extração por IA")).not.toBeInTheDocument());
    expect(await screen.findByText("45 ng/mL")).toBeInTheDocument();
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

    await user.click(screen.getByRole("button", { name: "Gravar áudio" }));
    expect(await screen.findByText(/Gravando…/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Parar gravação" }));
    expect(await screen.findByText(/Paciente relata dor de cabeça há dois dias/)).toBeInTheDocument();
    expect(fakeTrack.stop).toHaveBeenCalled();

    vi.unstubAllGlobals();
    delete (navigator as unknown as { mediaDevices?: unknown }).mediaDevices;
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

  it("shows an empty state when the patient has no issued documents", async () => {
    clinicalDb.clinicalDocuments = [];
    signIn("patient");
    nav.pathname = "/portal";
    renderWithProviders(<PatientPortalPage />);
    expect(await screen.findByText("Nenhum documento emitido ainda")).toBeInTheDocument();
  });
});
