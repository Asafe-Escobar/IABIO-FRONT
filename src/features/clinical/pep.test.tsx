import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import QRCode from "qrcode";
import { describe, expect, it, vi } from "vitest";

import { ClinicalPage } from "@/features/clinical/clinical-page";
import { PublicDocumentVerification } from "@/features/clinical/public-document-verification";
import { clinicalDb } from "@/mocks/clinical";
import { server } from "@/mocks/node";
import { renderWithProviders, signIn } from "@/test/utils";

const nav = vi.hoisted(() => ({ pathname: "/clinical" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => nav.pathname,
  useParams: () => ({}),
}));
vi.mock("qrcode", () => ({ default: { toDataURL: vi.fn(async () => "data:image/png;base64,DOCQR") } }));

function printArea(): HTMLElement {
  const area = document.getElementById("print-area");
  if (!area) throw new Error("print area was not rendered");
  return area;
}

async function openClinical() {
  signIn("doctor");
  nav.pathname = "/clinical";
  const utils = renderWithProviders(<ClinicalPage />);
  await screen.findByRole("heading", { name: "Maria Souza", level: 2 });
  return { ...utils, user: userEvent.setup() };
}

describe("SOAP physical exam and hypotheses", () => {
  it("saves, displays and prints the physical exam and diagnostic hypotheses", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    const { user } = await openClinical();
    await user.click(screen.getByRole("tab", { name: "Prontuário SOAP" }));

    // seeded note shows the new fields
    expect(await screen.findAllByText("Mucosas coradas, hidratada, ausculta pulmonar limpa.")).not.toHaveLength(0);
    expect(screen.getAllByText("Resistência insulínica").length).toBeGreaterThan(0);

    await user.type(screen.getByLabelText("Subjetivo"), "Dor epigástrica há 3 dias.");
    await user.type(screen.getByLabelText("Exame físico"), "ABD doloroso à palpação profunda.");
    await user.type(screen.getByLabelText("Avaliação"), "Gastrite aguda.");
    await user.type(screen.getByLabelText("Hipóteses"), "Gastrite, DRGE");
    await user.click(screen.getByRole("button", { name: "Salvar rascunho" }));

    expect(await screen.findByText("ABD doloroso à palpação profunda.")).toBeInTheDocument();
    expect(screen.getByText("DRGE")).toBeInTheDocument();
    const saved = clinicalDb.notes[0]!;
    expect(saved.physicalExam).toBe("ABD doloroso à palpação profunda.");
    expect(saved.hypotheses).toEqual(["Gastrite", "DRGE"]);

    const draftCard = screen.getByText("ABD doloroso à palpação profunda.").closest("article")!;
    await user.click(within(draftCard).getByRole("button", { name: "Imprimir / Salvar PDF" }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    const area = printArea();
    expect(within(area).getByText("Exame físico")).toBeInTheDocument();
    expect(within(area).getByText("ABD doloroso à palpação profunda.")).toBeInTheDocument();
    expect(within(area).getByText("Hipóteses diagnósticas")).toBeInTheDocument();
    expect(within(area).getByText(/• Gastrite/)).toBeInTheDocument();
    expect(within(area).getByText(/• DRGE/)).toBeInTheDocument();
    expect(within(area).getByText("RASCUNHO")).toBeInTheDocument();
    print.mockRestore();
  });
});

describe("PEP: vital signs, clinical profile, specialty assessments", () => {
  it("registers vital signs with automatic BMI and validates empty submissions", async () => {
    const { user } = await openClinical();
    await user.click(screen.getByRole("tab", { name: "Sinais vitais" }));

    expect(await screen.findByText("120/80 mmHg")).toBeInTheDocument();
    expect(screen.getByText(/25,69 · Sobrepeso/)).toBeInTheDocument();
    expect(screen.getByText("Paciente estável.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Registrar sinais vitais" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Informe ao menos um sinal vital.");

    const before = clinicalDb.vitalSigns.length;
    await user.type(screen.getByLabelText("Pressão sistólica"), "130");
    await user.type(screen.getByLabelText("Pressão diastólica"), "85");
    await user.type(screen.getByLabelText("Frequência cardíaca"), "78");
    await user.type(screen.getByLabelText("Temperatura"), "36.7");
    await user.type(screen.getByLabelText("Saturação de oxigênio"), "97");
    await user.type(screen.getByLabelText("Peso (kg)"), "80");
    await user.type(screen.getByLabelText("Altura (cm)"), "180");
    expect(screen.getByText(/IMC estimado:/)).toHaveTextContent("24,69");
    await user.type(screen.getByLabelText("Observações dos sinais vitais"), "Aferição em consulta.");
    await user.click(screen.getByRole("button", { name: "Registrar sinais vitais" }));

    await waitFor(() => expect(clinicalDb.vitalSigns).toHaveLength(before + 1));
    expect(clinicalDb.vitalSigns[0]).toMatchObject({ systolic: 130, diastolic: 85, heartRate: 78, weightKg: 80, heightCm: 180, bmi: 24.69, notes: "Aferição em consulta." });
    expect(await screen.findByText("130/85 mmHg")).toBeInTheDocument();
    expect(screen.getByText(/24,69 · Eutrófico/)).toBeInTheDocument();
    expect(screen.getByText("Aferição em consulta.")).toBeInTheDocument();
  });

  it("upserts the clinical profile (update and create)", async () => {
    const { user } = await openClinical();
    await user.click(screen.getByRole("tab", { name: "Perfil clínico" }));

    const blood = await screen.findByLabelText("Tipo sanguíneo");
    expect(blood).toHaveValue("O+");
    expect(screen.getByLabelText("Condições crônicas")).toHaveValue("Resistência insulínica");
    expect(screen.getByLabelText("Medicações em uso")).toHaveValue("Vitamina D 2000 UI");

    await user.selectOptions(blood, "A+");
    await user.clear(screen.getByLabelText("Condições crônicas"));
    await user.type(screen.getByLabelText("Condições crônicas"), "Hipertensão{enter}Diabetes");
    await user.clear(screen.getByLabelText("Medicações em uso"));
    await user.type(screen.getByLabelText("Medicações em uso"), "Losartana 50 mg");
    await user.click(screen.getByRole("button", { name: "Salvar perfil clínico" }));

    await waitFor(() => expect(clinicalDb.clinicalProfiles.find((p) => p.patientContactId === "p-0001")).toMatchObject({ bloodType: "A+", chronicConditions: ["Hipertensão", "Diabetes"], currentMedications: ["Losartana 50 mg"] }));
    expect(await screen.findByText(/Atualizado em/)).toBeInTheDocument();

    // João has no profile yet → create (upsert) via the same form
    await user.click(screen.getByRole("button", { name: "João Lima" }));
    await user.click(screen.getByRole("tab", { name: "Perfil clínico" }));
    expect(await screen.findByText(/Nenhum perfil clínico registrado ainda/)).toBeInTheDocument();
    await user.selectOptions(await screen.findByLabelText("Tipo sanguíneo"), "B-");
    await user.type(screen.getByLabelText("Condições crônicas"), "Asma leve");
    await user.click(screen.getByRole("button", { name: "Salvar perfil clínico" }));
    await waitFor(() => expect(clinicalDb.clinicalProfiles.find((p) => p.patientContactId === "p-0002")).toMatchObject({ bloodType: "B-", chronicConditions: ["Asma leve"] }));
  });

  it("renders structured specialty forms, filters the list and saves an assessment", async () => {
    const { user } = await openClinical();
    await user.click(screen.getByRole("tab", { name: "Avaliações" }));

    expect(await screen.findByText("Café da manhã leve, almoço equilibrado e jantar tardio.")).toBeInTheDocument();
    expect(screen.getByText(/Boa adesão inicial/)).toBeInTheDocument();

    // filter hides the nutritionist assessment
    await user.selectOptions(screen.getByLabelText("Filtrar avaliações por especialidade"), "physician");
    expect(await screen.findByText("Sem avaliações")).toBeInTheDocument();
    expect(screen.getByText("Nenhuma avaliação desta especialidade ainda.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ver todas as especialidades" }));
    expect(await screen.findByText("Café da manhã leve, almoço equilibrado e jantar tardio.")).toBeInTheDocument();

    // empty submission shows a clear error
    await user.click(screen.getByRole("button", { name: "Registrar avaliação" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Informe ao menos um campo da avaliação.");

    // physiotherapist structured form
    await user.selectOptions(screen.getByLabelText("Especialidade da avaliação"), "physiotherapist");
    expect(screen.getByLabelText("Avaliação funcional")).toBeInTheDocument();
    expect(screen.getByLabelText("Testes de força")).toBeInTheDocument();
    expect(screen.getByLabelText("ADM (amplitude de movimento)")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Avaliação funcional"), "Marcha atáxica leve.");
    await user.type(screen.getByLabelText("Testes de força"), "Grau 4 em membros inferiores.");
    await user.type(screen.getByLabelText("Observações da avaliação"), "Retorno em 30 dias.");
    await user.click(screen.getByRole("button", { name: "Registrar avaliação" }));

    await waitFor(() => expect(clinicalDb.specialtyAssessments[0]).toMatchObject({ specialty: "physiotherapist", data: { avaliacaoFuncional: "Marcha atáxica leve.", testesForca: "Grau 4 em membros inferiores." }, notes: "Retorno em 30 dias." }));
    expect(await screen.findByText("Marcha atáxica leve.")).toBeInTheDocument();
    expect(screen.getByText("Fisioterapia")).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Filtrar avaliações por especialidade"), "physiotherapist");
    await waitFor(() => expect(screen.queryByText("Café da manhã leve, almoço equilibrado e jantar tardio.")).not.toBeInTheDocument());
    expect(screen.getByText("Marcha atáxica leve.")).toBeInTheDocument();
  });
});

describe("clinical documents and public verification", () => {
  it("lists, emits, cancels and prints clinical documents with QR to the public verification", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:mock") });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
    const { user } = await openClinical();
    await user.click(screen.getByRole("tab", { name: "Documentos" }));

    // seeded declaration (the kind label and the title match; both are inside the same card)
    const seededCard = (await screen.findAllByText("Declaração de comparecimento")).map((el) => el.closest("article")).find((card): card is HTMLElement => card !== null)!;
    expect(within(seededCard).getByText("Emitido")).toBeInTheDocument();
    expect(within(seededCard).getByText("doc-demo-code-0001")).toBeInTheDocument();
    expect(within(seededCard).getByText(/compareceu à consulta nesta unidade/)).toBeInTheDocument();

    // required fields validation
    await user.click(screen.getByRole("button", { name: "Emitir documento" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Preencha ao menos um campo do documento.");

    // emit a medical certificate (specific fields for the type)
    expect(screen.getByLabelText("Título do documento")).toHaveValue("Atestado médico");
    await user.type(screen.getByLabelText("Dias de afastamento"), "3");
    await user.type(screen.getByLabelText("CID-10 (opcional)"), "E88.8");
    await user.type(screen.getByLabelText("Conteúdo do atestado"), "Paciente necessita de 3 dias de repouso.");
    await user.click(screen.getByRole("button", { name: "Emitir documento" }));

    await waitFor(() => expect(clinicalDb.clinicalDocuments[0]).toMatchObject({ kind: "medical_certificate", title: "Atestado médico", status: "issued", body: { days: 3, cid: "E88.8", text: "Paciente necessita de 3 dias de repouso." } }));
    const issued = clinicalDb.clinicalDocuments[0]!;
    const issuedCard = (await screen.findByText("Paciente necessita de 3 dias de repouso.")).closest("article")!;
    expect(within(issuedCard).getByText("3 dia(s)")).toBeInTheDocument();
    expect(within(issuedCard).getByText(issued.verificationCode)).toBeInTheDocument();

    // print the issued document: letterhead + QR pointing to the public verification URL
    await user.click(within(issuedCard).getByRole("button", { name: "Imprimir / Salvar PDF" }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    let area = printArea();
    expect(within(area).getByText("Minha Clínica")).toBeInTheDocument();
    expect(within(area).getByText("Maria Souza")).toBeInTheDocument();
    expect(within(area).getAllByText("Atestado médico").length).toBeGreaterThan(0);
    expect(within(area).getByText("Paciente necessita de 3 dias de repouso.")).toBeInTheDocument();
    expect(within(area).getByText("3 dia(s)")).toBeInTheDocument();
    expect(within(area).getByText(issued.verificationCode)).toBeInTheDocument();
    expect(within(area).getAllByText(new RegExp(`/verificar-documento/${issued.verificationCode}`)).length).toBeGreaterThan(0);
    expect(within(area).getByRole("img", { name: `QR code de verificação do documento ${issued.verificationCode}` })).toHaveAttribute("src", "data:image/png;base64,DOCQR");
    // the QR code itself encodes the public verification URL for this document code
    expect(vi.mocked(QRCode.toDataURL)).toHaveBeenCalledWith(expect.stringContaining(`/verificar-documento/${issued.verificationCode}`), expect.any(Object));
    expect(within(area).getByText("Documento gerado pelo sistema · Minha Clínica")).toBeInTheDocument();

    // change type → fields switch to exam request
    await user.selectOptions(screen.getByLabelText("Tipo de documento"), "exam_request");
    expect(screen.getByLabelText("Exames solicitados")).toBeInTheDocument();
    expect(screen.getByLabelText("Orientações da solicitação")).toBeInTheDocument();
    expect(screen.queryByLabelText("Dias de afastamento")).not.toBeInTheDocument();

    // cancel the seeded declaration
    await user.click(within(seededCard).getByRole("button", { name: "Cancelar documento" }));
    await waitFor(() => expect(clinicalDb.clinicalDocuments.find((d) => d.id === "doc-1")?.status).toBe("cancelled"));
    expect(await within(seededCard).findByText("Cancelado")).toBeInTheDocument();
    expect(within(seededCard).queryByRole("button", { name: "Cancelar documento" })).not.toBeInTheDocument();

    // printing the cancelled document carries the CANCELADO watermark
    await user.click(within(seededCard).getByRole("button", { name: "Imprimir / Salvar PDF" }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(2));
    area = printArea();
    expect(within(area).getByText("CANCELADO")).toBeInTheDocument();
    expect(within(area).getByText(/Documento cancelado/)).toBeInTheDocument();
    print.mockRestore();
  });

  it("verifies a clinical document publicly with only the minimal verification data (no title/body, masked patient)", async () => {
    renderWithProviders(<PublicDocumentVerification code="doc-demo-code-0001" />);
    expect((await screen.findAllByText("Documento válido")).length).toBeGreaterThan(0);
    expect(screen.getByText("Documento válido", { selector: "h2" })).toBeInTheDocument();
    expect(screen.getByText("Tipo de documento")).toBeInTheDocument();
    expect(screen.getByText("Declaração de comparecimento")).toBeInTheDocument();
    expect(screen.getByText("Status")).toBeInTheDocument();
    expect(screen.getByText("Emitido")).toBeInTheDocument();
    expect(screen.getByText("Data de emissão")).toBeInTheDocument();
    // patient name is masked by the API (initials + ***), never the full name
    expect(screen.getByText("M*** S***")).toBeInTheDocument();
    expect(screen.queryByText("Maria Souza")).not.toBeInTheDocument();
    expect(screen.getByText("Emitido por")).toBeInTheDocument();
    expect(screen.getByText("Dra. Helena Médica")).toBeInTheDocument();
    expect(screen.getByText("Médico(a)")).toBeInTheDocument();
    expect(screen.getByText("doc-demo-code-0001")).toBeInTheDocument();
    // the clinical content (body/title) is not part of the public verification contract
    expect(screen.queryByText(/compareceu à consulta nesta unidade/)).not.toBeInTheDocument();
    expect(screen.getByText(/O conteúdo clínico completo não é divulgado publicamente/)).toBeInTheDocument();
  });

  it("handles a minimal response with null specialty/patient and no title/body fields", async () => {
    server.use(
      http.get("http://api.test/v1/public/clinical-documents/:code", () =>
        HttpResponse.json({
          kind: "referral",
          status: "issued",
          issuedAt: "2026-12-20T12:00:00.000Z",
          issuerName: "Admin Master",
          specialty: null,
          patientName: null,
        }),
      ),
    );
    renderWithProviders(<PublicDocumentVerification code="minimal-code" />);
    expect(await screen.findByText("Encaminhamento")).toBeInTheDocument();
    expect(screen.getByText("Admin Master")).toBeInTheDocument();
    expect(screen.getByText("Não informado")).toBeInTheDocument();
    expect(screen.queryByText("Especialidade")).not.toBeInTheDocument();
    expect(screen.queryByText("Conteúdo do documento")).not.toBeInTheDocument();
  });

  it("shows the cancelled status and the not-found message for unknown codes", async () => {
    clinicalDb.clinicalDocuments[0]!.status = "cancelled";
    const { unmount } = renderWithProviders(<PublicDocumentVerification code="doc-demo-code-0001" />);
    expect((await screen.findAllByText("Documento cancelado")).length).toBeGreaterThan(0);
    expect(screen.getByText("Cancelado")).toBeInTheDocument();
    expect(screen.queryByText(/compareceu à consulta nesta unidade/)).not.toBeInTheDocument();
    unmount();

    renderWithProviders(<PublicDocumentVerification code="codigo-inexistente" />);
    expect(await screen.findByText("Documento não encontrado")).toBeInTheDocument();
    expect(screen.getByText(/Não encontramos nenhum documento clínico com este código/)).toBeInTheDocument();
  });
});

describe("pre-consult AI summary, timeline types and evolution summary", () => {
  it("generates and views the pre-consult AI summary and its history at the top of the overview", async () => {
    const { user } = await openClinical();

    expect(await screen.findByRole("heading", { name: "Resumo pré-consulta por IA" })).toBeInTheDocument();
    expect(await screen.findByText(/Paciente em acompanhamento para resistência insulínica/)).toBeInTheDocument();
    expect(screen.getByText("Peso em queda de 74,2 kg para 72,5 kg em 28 dias.")).toBeInTheDocument();
    expect(screen.getByText("Repetir ferritina em 8 semanas.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Ver histórico/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Gerar novamente" }));
    expect(await screen.findByText(/Resumo pré-consulta de Maria Souza: paciente em acompanhamento multiprofissional/)).toBeInTheDocument();
    expect(clinicalDb.preConsultSummaries.filter((s) => s.patientContactId === "p-0001")).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "Ver histórico (1)" }));
    expect(await screen.findByText(/Paciente em acompanhamento para resistência insulínica/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ocultar histórico" }));
    expect(screen.queryByText(/Paciente em acompanhamento para resistência insulínica/)).not.toBeInTheDocument();
  });

  it("shows the empty pre-consult state and generates a summary for a patient without prior summaries", async () => {
    const { user } = await openClinical();
    await user.click(screen.getByRole("button", { name: "João Lima" }));
    expect(await screen.findByText("Nenhum resumo pré-consulta gerado ainda")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Gerar resumo pré-consulta com IA" }));
    expect(await screen.findByText(/Resumo pré-consulta de João Lima/)).toBeInTheDocument();
    expect(clinicalDb.preConsultSummaries.filter((s) => s.patientContactId === "p-0002")).toHaveLength(1);
  });

  it("filters and prints the timeline including vital signs, specialty assessments and clinical documents", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    const { user } = await openClinical();
    await user.click(screen.getByRole("tab", { name: "Evolução" }));

    const filter = await screen.findByLabelText("Filtrar linha do tempo");
    expect(within(filter).getByRole("option", { name: "Sinais vitais" })).toBeInTheDocument();
    expect(within(filter).getByRole("option", { name: "Avaliação por especialidade" })).toBeInTheDocument();
    expect(within(filter).getByRole("option", { name: "Documento clínico" })).toBeInTheDocument();

    await user.selectOptions(filter, "vital_signs");
    expect(await screen.findByText(/PA 120\/80 mmHg/)).toBeInTheDocument();
    expect(screen.queryByText(/Prontuário SOAP \(validado\)/)).not.toBeInTheDocument();

    await user.selectOptions(filter, "specialty_assessment");
    expect(await screen.findByText(/Boa adesão inicial/)).toBeInTheDocument();

    await user.selectOptions(filter, "clinical_document");
    expect(await screen.findByText(/Declaração de comparecimento: Declaração de comparecimento/)).toBeInTheDocument();
    expect(screen.getByText("emitido")).toBeInTheDocument();

    const printButton = screen.getByRole("button", { name: "Imprimir resumo da evolução" });
    await waitFor(() => expect(printButton).toBeEnabled());
    await user.click(printButton);
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    const area = printArea();
    expect(within(area).getByText("Sinais vitais")).toBeInTheDocument();
    expect(within(area).getByText(/PA 120\/80 mmHg/)).toBeInTheDocument();
    expect(within(area).getByText("Avaliação (Nutrição)")).toBeInTheDocument();
    expect(within(area).getByText("Declaração de comparecimento: Declaração de comparecimento")).toBeInTheDocument();
    print.mockRestore();
  });
});
