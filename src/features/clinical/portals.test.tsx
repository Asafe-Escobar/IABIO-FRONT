import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AgendaPage } from "@/features/agenda/agenda-page";
import { ClinicalPage } from "@/features/clinical/clinical-page";
import { PatientPortalPage } from "@/features/patient/patient-page";
import { clinicalDb } from "@/mocks/clinical";
import { homePathFor, navItemsFor, ROLE_LABELS } from "@/lib/navigation";
import { renderWithProviders, signIn } from "@/test/utils";

const nav = vi.hoisted(() => ({ pathname: "/clinical" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => nav.pathname,
  useParams: () => ({}),
}));
vi.mock("qrcode", () => ({ default: { toDataURL: vi.fn(async () => "data:image/png;base64,QR") } }));

function printArea(): HTMLElement {
  const area = document.getElementById("print-area");
  if (!area) throw new Error("print area was not rendered");
  return area;
}

describe("sector hierarchy (navigation)", () => {
  it("gives each sector only its own portal", () => {
    expect(navItemsFor("doctor").map((i) => i.href)).toEqual(["/dashboard", "/clinical", "/patients", "/messages"]);
    expect(navItemsFor("patient").map((i) => i.href)).toEqual(["/portal"]);
    const reception = navItemsFor("agent").map((i) => i.href);
    expect(reception[0]).toBe("/dashboard");
    expect(reception).toContain("/inbox");
    expect(reception).toContain("/agenda");
    expect(reception).not.toContain("/clinical");
    expect(reception).not.toContain("/portal");
    const baseUser = { kind: "user" as const, id: "u", tenantId: "t", name: "n", email: "e", online: true, active: true, mustChangePassword: false, lastLoginAt: null, createdAt: "", activeTenant: null };
    expect(homePathFor({ ...baseUser, role: "doctor" })).toBe("/dashboard");
    expect(homePathFor({ ...baseUser, role: "admin" })).toBe("/dashboard");
    expect(homePathFor({ ...baseUser, role: "manager" })).toBe("/dashboard");
    expect(homePathFor({ ...baseUser, role: "agent" })).toBe("/dashboard");
    expect(homePathFor({ ...baseUser, role: "patient" })).toBe("/portal");
    expect(ROLE_LABELS.doctor).toBe("Médico");
    expect(ROLE_LABELS.patient).toBe("Paciente");
  });

  it("blocks other sectors' pages in the UI guard", async () => {
    signIn("agent");
    nav.pathname = "/clinical";
    renderWithProviders(<ClinicalPage />);
    expect(await screen.findByText("Acesso restrito")).toBeInTheDocument();
  });
});

describe("doctor portal (clinical sector)", () => {
  it("saves and validates a SOAP note, handles a clinical check-in alert and signs with a CDS override", async () => {
    signIn("doctor");
    nav.pathname = "/clinical";
    renderWithProviders(<ClinicalPage />);
    const user = userEvent.setup();

    expect(await screen.findByRole("heading", { name: "Consultório" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Maria Souza" })).toHaveAttribute("aria-pressed", "true");
    // the clinical workspace opens on the overview tab
    expect(screen.getByRole("tab", { name: "Visão geral" })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("tab", { name: "Prontuário SOAP" }));
    expect(await screen.findByText("Cansaço à tarde e sono ruim.")).toBeInTheDocument();

    // new SOAP draft → validate
    await user.type(screen.getByLabelText("Subjetivo"), "Dores no joelho ao subir escada.");
    await user.type(screen.getByLabelText("CID-10"), "M17");
    await user.click(screen.getByRole("button", { name: "Salvar rascunho" }));
    expect(await screen.findByText("Dores no joelho ao subir escada.")).toBeInTheDocument();
    const validateButtons = await screen.findAllByRole("button", { name: "Validar prontuário" });
    await user.click(validateButtons[0]!);
    await waitFor(() => expect(screen.queryByText("Rascunho", { selector: "span" })).not.toBeInTheDocument());

    // clinical check-in alert
    await user.click(screen.getByRole("tab", { name: "Check-ins" }));
    expect(await screen.findByText(/Semana puxada, treinos falharam/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Marcar como tratado" }));
    expect(await screen.findByText("Sem alertas clínicos")).toBeInTheDocument();

    // prescription with a severe CDS alert (dipirona) is blocked until justified
    await user.click(screen.getByRole("button", { name: "João Lima" }));
    await user.click(screen.getByRole("tab", { name: "Receitas" }));
    expect(await screen.findByText(/Grave: Alergia registrada a dipirona/)).toBeInTheDocument();
    const signButton = screen.getByRole("button", { name: "Assinar com justificativa" });
    expect(signButton).toBeDisabled();
    await user.type(screen.getByLabelText("Justificativa para assinar mesmo assim"), "Alergia registrada por engano");
    await user.click(signButton);
    expect(await screen.findByText("Assinada")).toBeInTheDocument();
  });

  it("admin (master) opens the clinical workspace as well", async () => {
    signIn("admin");
    nav.pathname = "/clinical";
    renderWithProviders(<ClinicalPage />);
    expect(await screen.findByRole("heading", { name: "Consultório" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Maria Souza" })).toBeInTheDocument();
  });

  it("shows the multi-professional team and filters the shared record by specialty", async () => {
    signIn("doctor");
    nav.pathname = "/clinical";
    renderWithProviders(<ClinicalPage />);
    const user = userEvent.setup();
    expect(await screen.findByText("Dr. Rafael Nutricionista · Nutricionista")).toBeInTheDocument();
    expect(screen.getByText("Enf. Carla Enfermeira · Enfermeiro(a)")).toBeInTheDocument();
    expect(screen.getByText(/Dra\. Helena Médica · Médico\(a\)/)).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Prontuário SOAP" }));
    expect(await screen.findByText("Recordatório alimentar: café da manhã leve, pouca proteína.")).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Filtrar por especialidade"), "nutritionist");
    expect(screen.getByText("Recordatório alimentar: café da manhã leve, pouca proteína.")).toBeInTheDocument();
    expect(screen.queryByText("Cansaço à tarde e sono ruim.")).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Filtrar por especialidade"), "all");
    expect(screen.getByText("Cansaço à tarde e sono ruim.")).toBeInTheDocument();
  });

  it("generates and lists an AI analysis of the integrated patient map", async () => {
    signIn("doctor");
    nav.pathname = "/clinical";
    renderWithProviders(<ClinicalPage />);
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Maria Souza", level: 2 });
    await user.click(screen.getByRole("tab", { name: "Prontuário SOAP" }));
    await screen.findByText("Cansaço à tarde e sono ruim.");
    expect(screen.getByText("Dra. Helena Médica · Médico(a)")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Evolução" }));
    // The AI reading appears both in the latest-reading card and in the timeline.
    expect((await screen.findAllByText(/Evolução de Maria Souza: peso em queda/)).length).toBeGreaterThan(0);
    expect((await screen.findAllByText("Prontuário SOAP (validado)")).length).toBeGreaterThan(0);
    // timeline filter narrows the trail to one event type
    await user.selectOptions(screen.getByLabelText("Filtrar linha do tempo"), "exam");
    expect(await screen.findByText("Exame · Lab Central")).toBeInTheDocument();
    expect(screen.getByText(/1 anexo\(s\)/)).toBeInTheDocument();
    expect(screen.queryByText("Prontuário SOAP (validado)")).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Filtrar linha do tempo"), "all");
    expect((await screen.findAllByText("Prontuário SOAP (validado)")).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Gerar leitura de evolução agora" }));
    expect((await screen.findAllByText(/Leitura de evolução gerada agora para Maria Souza/)).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("tab", { name: "Análise IA" }));
    expect(await screen.findByText("Nenhuma análise gerada ainda")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Foco da análise"), "Correlacionar sono e exames");
    await user.click(screen.getByRole("button", { name: "Analisar com IA" }));
    expect(await screen.findByText(/Resumo integrado de Maria Souza/)).toBeInTheDocument();
    expect(screen.getByText(/Foco: Correlacionar sono e exames/)).toBeInTheDocument();
    expect(screen.getByText(/Atenção: Ferritina 32 ng\/mL/)).toBeInTheDocument();
    expect(screen.getByText("Perguntas para a próxima consulta")).toBeInTheDocument();
    expect(clinicalDb.aiAnalyses).toHaveLength(1);
  });

  it("attaches a document/photo to an exam and opens a private attachment", async () => {
    signIn("doctor");
    nav.pathname = "/clinical";
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:mock-attachment") });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
    renderWithProviders(<ClinicalPage />);
    const user = userEvent.setup();

    await screen.findByRole("heading", { name: "Maria Souza", level: 2 });
    await user.click(screen.getByRole("tab", { name: "Exames" }));
    expect(await screen.findByRole("button", { name: "hemograma.pdf" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "hemograma.pdf" }));
    await waitFor(() => expect(open).toHaveBeenCalledWith("blob:mock-attachment", "_blank", "noopener"));

    // attach a file to the existing exam
    await user.upload(screen.getByLabelText("Anexar arquivo ao exame"), new File(["%PDF-1.4"], "novo-exame.pdf", { type: "application/pdf" }));
    expect(await screen.findByRole("button", { name: "novo-exame.pdf" })).toBeInTheDocument();

    // register an exam with only a photo (analytes are optional)
    const before = clinicalDb.exams.length;
    await user.upload(screen.getByLabelText(/Documento ou foto/), new File(["foto"], "bioimpedancia.jpg", { type: "image/jpeg" }));
    await user.click(screen.getByRole("button", { name: "Registrar exame" }));
    await waitFor(() => expect(clinicalDb.exams).toHaveLength(before + 1));
    await waitFor(() => expect(clinicalDb.exams[0]?.attachments?.[0]?.fileName).toBe("bioimpedancia.jpg"));
    expect(await screen.findAllByRole("button", { name: "bioimpedancia.jpg" })).not.toHaveLength(0);

    // unsupported format is rejected before creating an exam
    const count = clinicalDb.exams.length;
    fireEvent.change(screen.getByLabelText(/Documento ou foto/), { target: { files: [new File(["texto"], "laudo.txt", { type: "text/plain" })] } });
    const register = screen.getByRole("button", { name: "Registrar exame" });
    await waitFor(() => expect(register).toBeEnabled());
    await user.click(register);
    await waitFor(() => expect(screen.getByRole("button", { name: "Registrar exame" })).toBeEnabled());
    expect(clinicalDb.exams).toHaveLength(count);
    open.mockRestore();
  });

  it("exposes the clinical sector to doctors only", async () => {
    signIn("patient");
    nav.pathname = "/clinical";
    renderWithProviders(<ClinicalPage />);
    expect(await screen.findByText("Acesso restrito")).toBeInTheDocument();
  });
});

describe("clinical overview (default tab)", () => {
  it("opens on the overview with patient header, alert badge and the six summary cards", async () => {
    signIn("doctor");
    nav.pathname = "/clinical";
    renderWithProviders(<ClinicalPage />);

    expect(await screen.findByRole("heading", { name: "Maria Souza", level: 2 })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Visão geral" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByText("1 alerta aberto")).toBeInTheDocument();
    expect(screen.getByText("1 de check-in")).toBeInTheDocument();

    const nextCard = screen.getByRole("heading", { name: "Próxima consulta" }).closest("section")!;
    expect(await within(nextCard).findByText("Retorno")).toBeInTheDocument();
    expect(within(nextCard).getByText(/Dra\. Helena Médica/)).toBeInTheDocument();

    const bodyCard = screen.getByRole("heading", { name: "Composição corporal" }).closest("section")!;
    expect(await within(bodyCard).findByText("72,5 kg")).toBeInTheDocument();
    expect(within(bodyCard).getByText("25,8%")).toBeInTheDocument();
    expect(within(bodyCard).getByText("53,9 kg")).toBeInTheDocument();
    expect(within(bodyCard).getByText("−1,7 kg")).toBeInTheDocument();
    expect(within(bodyCard).getByText("−1,3 p.p.")).toBeInTheDocument();
    expect(within(bodyCard).getByText("+0,5 kg")).toBeInTheDocument();

    const alertsCard = screen.getByRole("heading", { name: "Alertas de exames e check-ins" }).closest("section")!;
    expect(await within(alertsCard).findByText(/Semana puxada, treinos falharam/)).toBeInTheDocument();
    expect(within(alertsCard).getByText("Nenhum exame crítico.")).toBeInTheDocument();

    const evolutionCard = screen.getByRole("heading", { name: "Evolução por IA" }).closest("section")!;
    expect(await within(evolutionCard).findByText(/Evolução de Maria Souza: peso em queda/)).toBeInTheDocument();
    expect(within(evolutionCard).getByText("Nível de atenção")).toBeInTheDocument();

    const notesCard = screen.getByRole("heading", { name: "Prontuário" }).closest("section")!;
    expect(await within(notesCard).findByText("notas validadas")).toBeInTheDocument();
    expect(within(notesCard).getByText("rascunhos")).toBeInTheDocument();

    const rxCard = screen.getByRole("heading", { name: "Receitas ativas" }).closest("section")!;
    expect(await within(rxCard).findByText("Vitamina D")).toBeInTheDocument();
    expect(within(rxCard).getByText("Assinada")).toBeInTheDocument();
  });

  it("shows critical exam alerts in the overview card and adds them to the open-alerts badge", async () => {
    clinicalDb.exams[0]!.analytes[0]!.critical = true;
    signIn("doctor");
    nav.pathname = "/clinical";
    renderWithProviders(<ClinicalPage />);

    expect(await screen.findByText("2 alertas abertos")).toBeInTheDocument();
    expect(screen.getByText("1 de exame crítico · 1 de check-in")).toBeInTheDocument();
    const alertsCard = screen.getByRole("heading", { name: "Alertas de exames e check-ins" }).closest("section")!;
    expect(await within(alertsCard).findByText("Ferritina")).toBeInTheDocument();
    expect(within(alertsCard).getByText("32 ng/mL")).toBeInTheDocument();
  });

  it("lists the tabs in the new order and navigates from each card CTA to its tab", async () => {
    signIn("doctor");
    nav.pathname = "/clinical";
    renderWithProviders(<ClinicalPage />);
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Maria Souza", level: 2 });

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent?.trim())).toEqual([
      "Visão geral",
      "Prontuário SOAP",
      "Evolução",
      "Exames",
      "Sinais vitais",
      "Perfil clínico",
      "Avaliações",
      "Documentos",
      "Composição",
      "Receitas",
      "Check-ins",
      "Relatórios",
      "Análise IA",
    ]);

    await user.click(await screen.findByRole("button", { name: "Ver evolução" }));
    expect(screen.getByRole("tab", { name: "Evolução" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByRole("heading", { name: "Leitura de evolução por IA" })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Visão geral" }));
    await user.click(await screen.findByRole("button", { name: "Abrir prontuário" }));
    expect(await screen.findByRole("heading", { name: "Novo prontuário SOAP" })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Visão geral" }));
    await user.click(await screen.findByRole("button", { name: "Ver composição" }));
    expect(await screen.findByRole("heading", { name: "Nova medida de composição corporal" })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Visão geral" }));
    await user.click(await screen.findByRole("button", { name: "Ver receitas" }));
    expect(await screen.findByRole("heading", { name: "Nova receita" })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Visão geral" }));
    await user.click(await screen.findByRole("button", { name: "Ver exames" }));
    expect(await screen.findByRole("heading", { name: "Novo exame / analito" })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Visão geral" }));
    await user.click(await screen.findByRole("button", { name: "Ver check-ins" }));
    expect(await screen.findByText(/Semana puxada, treinos falharam/)).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Visão geral" }));
    await user.click(await screen.findByRole("button", { name: "Ver linha do tempo" }));
    expect(screen.getByRole("tab", { name: "Evolução" })).toHaveAttribute("aria-selected", "true");
  });

  it("filters the patient list by name, switches patients and links to /patients", async () => {
    signIn("doctor");
    nav.pathname = "/clinical";
    renderWithProviders(<ClinicalPage />);
    const user = userEvent.setup();

    expect(await screen.findByRole("heading", { name: "Maria Souza", level: 2 })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cadastrar paciente" })).toHaveAttribute("href", "/patients");

    const search = screen.getByLabelText("Buscar paciente no Consultório");
    await user.type(search, "joão");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Maria Souza" })).not.toBeInTheDocument());
    const joao = screen.getByRole("button", { name: "João Lima" });
    await user.click(joao);
    expect(joao).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByRole("heading", { name: "João Lima", level: 2 })).toBeInTheDocument();

    // João has only a future appointment and a draft prescription: overview shows friendly empty states
    const nextCard = screen.getByRole("heading", { name: "Próxima consulta" }).closest("section")!;
    expect(await within(nextCard).findByText("1ª consulta")).toBeInTheDocument();
    expect(await screen.findByText("Sem alertas abertos")).toBeInTheDocument();
    expect(await screen.findByText("Nenhuma medida registrada")).toBeInTheDocument();
    expect(await screen.findByText("Tudo em dia")).toBeInTheDocument();
    expect(await screen.findByText("Nenhuma leitura de evolução ainda")).toBeInTheDocument();
    expect(await screen.findByText("Nenhum prontuário registrado")).toBeInTheDocument();
    expect(await screen.findByText("Nenhuma receita ativa")).toBeInTheDocument();
    expect(screen.getByText("1 rascunho aguardando assinatura.")).toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "inexistente");
    expect(screen.getByText(/Nenhum paciente encontrado para/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ver todos os pacientes" }));
    expect(await screen.findByRole("button", { name: "Maria Souza" })).toBeInTheDocument();
  });

  it("shows a helpful empty state with links when there are no patients yet", async () => {
    clinicalDb.patients = [];
    signIn("doctor");
    nav.pathname = "/clinical";
    renderWithProviders(<ClinicalPage />);

    expect(await screen.findByText("Nenhum paciente no Consultório ainda")).toBeInTheDocument();
    expect(screen.getByText(/depois que você cadastra a pessoa em/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cadastrar paciente" })).toHaveAttribute("href", "/patients");
    expect(screen.getByRole("link", { name: "Abrir Agenda" })).toHaveAttribute("href", "/agenda");
    expect(screen.queryByRole("tab", { name: "Visão geral" })).not.toBeInTheDocument();
  });

  it("shows attractive CTA empty states on the overview and in every clinical tab", async () => {
    clinicalDb.patients = [{ id: "p-empty", name: "Paciente Novo" }];
    clinicalDb.alerts = [];
    signIn("doctor");
    nav.pathname = "/clinical";
    renderWithProviders(<ClinicalPage />);
    const user = userEvent.setup();

    expect(await screen.findByRole("heading", { name: "Paciente Novo", level: 2 })).toBeInTheDocument();
    expect(await screen.findByText("Sem alertas abertos")).toBeInTheDocument();
    expect(await screen.findByText("Nenhuma consulta agendada")).toBeInTheDocument();
    expect(await screen.findByText("Tudo em dia")).toBeInTheDocument();
    expect(await screen.findByText("Nenhuma leitura de evolução ainda")).toBeInTheDocument();
    expect(await screen.findByText("Nenhum prontuário registrado")).toBeInTheDocument();
    expect(await screen.findByText("Nenhuma receita ativa")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Prontuário SOAP" }));
    expect(await screen.findByText("Sem prontuários")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Escrever primeiro SOAP" })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Evolução" }));
    expect((await screen.findAllByText("Nenhuma leitura de evolução ainda")).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Gerar primeira leitura com IA" })).toBeInTheDocument();
    expect(await screen.findByText("Sem eventos")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Exames" }));
    expect(await screen.findByText("Sem exames")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Registrar primeiro exame" })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Composição" }));
    expect(await screen.findByText("Sem medidas")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Registrar primeira medida" })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Receitas" }));
    expect(await screen.findByText("Sem receitas")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Criar primeira receita" })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Check-ins" }));
    expect(await screen.findByText("Sem alertas clínicos")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Relatórios" }));
    expect(await screen.findByText("Sem relatórios")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Criar primeiro relatório" })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Análise IA" }));
    expect(await screen.findByText("Nenhuma análise gerada ainda")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Gerar primeira análise" })).toBeInTheDocument();
  });
});

describe("printable clinical documents", () => {
  it("prints a validated SOAP note and a draft with the RASCUNHO watermark", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    clinicalDb.notes.unshift({
      id: "n-draft",
      patientContactId: "p-0001",
      doctorUserId: "3e0b4c5d-6f7a-4b8c-9d2e-3f4a5b6c7d8e",
      subjective: "Sono irregular há duas semanas.",
      objective: "Peso 72,5 kg.",
      assessment: "Hipótese de privação de sono.",
      plan: "Higiene do sono.",
      physicalExam: "Exame físico sem alterações relevantes.",
      hypotheses: ["Privação de sono"],
      icdCodes: [],
      privateNotes: "Nota privada não deve ser impressa.",
      status: "draft",
      createdAt: new Date().toISOString(),
      validatedAt: null,
      authorName: "Dra. Helena Médica",
      authorSpecialty: "physician",
    });
    signIn("doctor");
    nav.pathname = "/clinical";
    renderWithProviders(<ClinicalPage />);
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Maria Souza", level: 2 });
    await user.click(screen.getByRole("tab", { name: "Prontuário SOAP" }));
    await screen.findByText("Sono irregular há duas semanas.");

    // draft note: watermark RASCUNHO
    const draftCard = screen.getByText("Sono irregular há duas semanas.").closest("article")!;
    await user.click(within(draftCard).getByRole("button", { name: "Imprimir / Salvar PDF" }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    let area = printArea();
    expect(within(area).getByText("Minha Clínica")).toBeInTheDocument();
    expect(within(area).getByText("Maria Souza")).toBeInTheDocument();
    expect(within(area).getByText("RASCUNHO")).toBeInTheDocument();
    expect(within(area).getByText("Sono irregular há duas semanas.")).toBeInTheDocument();
    expect(within(area).getByText("Hipótese de privação de sono.")).toBeInTheDocument();
    expect(within(area).getAllByText(/Dra\. Helena Médica/).length).toBeGreaterThan(0);
    expect(within(area).queryByText(/Nota privada não deve ser impressa/)).not.toBeInTheDocument();
    expect(within(area).getByText("Documento gerado pelo sistema · Minha Clínica")).toBeInTheDocument();

    // validated note: no watermark, brings CID and the SOAP content (private notes never printed)
    const validatedCard = screen.getByText("Cansaço à tarde e sono ruim.").closest("article")!;
    await user.click(within(validatedCard).getByRole("button", { name: "Imprimir / Salvar PDF" }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(2));
    area = printArea();
    expect(within(area).getByText("Prontuário validado")).toBeInTheDocument();
    expect(within(area).getByText("E88.8")).toBeInTheDocument();
    expect(within(area).getByText("Ajuste alimentar e caminhada 3x/semana")).toBeInTheDocument();
    expect(within(area).queryByText("RASCUNHO")).not.toBeInTheDocument();
    expect(within(area).queryByText(/Paciente ansiosa com exames/)).not.toBeInTheDocument();
    expect(within(area).getAllByText(/Dra\. Helena Médica/).length).toBeGreaterThan(0);
    print.mockRestore();
  });

  it("prints a signed prescription with verification code and QR code, and hides the print button on drafts", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    signIn("doctor");
    nav.pathname = "/clinical";
    renderWithProviders(<ClinicalPage />);
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Maria Souza", level: 2 });
    await user.click(screen.getByRole("tab", { name: "Receitas" }));

    const signedCard = (await screen.findByText(/Suplemento ·/)).closest("article")!;
    await user.click(within(signedCard).getByRole("button", { name: "Imprimir / Salvar PDF" }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    const area = printArea();
    expect(within(area).getByText("Minha Clínica")).toBeInTheDocument();
    expect(within(area).getByText("Maria Souza")).toBeInTheDocument();
    expect(within(area).getByText(/Vitamina D/)).toBeInTheDocument();
    expect(within(area).getByText(/Dose: 2000 UI/)).toBeInTheDocument();
    expect(within(area).getByText(/Posologia: 1x ao dia pela manhã/)).toBeInTheDocument();
    expect(within(area).getByText("qr-8f2c1a9e")).toBeInTheDocument();
    expect(within(area).getAllByText(/Dra\. Helena Médica/).length).toBeGreaterThan(0);
    expect(within(area).getByRole("img", { name: "QR code do código de verificação qr-8f2c1a9e" })).toHaveAttribute("src", "data:image/png;base64,QR");
    expect(within(area).getByText("Documento gerado pelo sistema · Minha Clínica")).toBeInTheDocument();

    // draft prescription (João) does not expose the print button
    await user.click(screen.getByRole("button", { name: "João Lima" }));
    await user.click(screen.getByRole("tab", { name: "Receitas" }));
    const draftCard = (await screen.findByText(/Simples ·/)).closest("article")!;
    expect(within(draftCard).queryByRole("button", { name: "Imprimir / Salvar PDF" })).not.toBeInTheDocument();
    print.mockRestore();
  });

  it("prints the evolution summary with the latest AI reading and the timeline", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    signIn("doctor");
    nav.pathname = "/clinical";
    renderWithProviders(<ClinicalPage />);
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Maria Souza", level: 2 });
    await user.click(screen.getByRole("tab", { name: "Evolução" }));

    const button = await screen.findByRole("button", { name: "Imprimir resumo da evolução" });
    await waitFor(() => expect(button).toBeEnabled());
    await user.click(button);
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    const area = printArea();
    expect(within(area).getByText("Minha Clínica")).toBeInTheDocument();
    expect(within(area).getByText("Maria Souza")).toBeInTheDocument();
    expect(within(area).getByText("Resumo da evolução")).toBeInTheDocument();
    expect(within(area).getAllByText(/Evolução de Maria Souza: peso em queda/).length).toBeGreaterThan(0);
    expect(within(area).getByText("Nível de atenção")).toBeInTheDocument();
    expect(within(area).getByText("Linha do tempo do paciente")).toBeInTheDocument();
    expect(within(area).getAllByText("Prontuário SOAP (validado)").length).toBeGreaterThan(0);
    expect(within(area).getByText("Exame · Lab Central")).toBeInTheDocument();
    expect(within(area).getByText("Documento gerado pelo sistema · Minha Clínica")).toBeInTheDocument();
    print.mockRestore();
  });

  it("prints only published reports in the Consultório", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    signIn("doctor");
    nav.pathname = "/clinical";
    renderWithProviders(<ClinicalPage />);
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Maria Souza", level: 2 });
    await user.click(screen.getByRole("tab", { name: "Relatórios" }));
    await screen.findByText("Seu plano dos próximos 90 dias");

    const draftCard = screen.getByText("Rascunho interno").closest("article")!;
    expect(within(draftCard).queryByRole("button", { name: "Imprimir / Salvar PDF" })).not.toBeInTheDocument();
    const publishedCard = screen.getByText("Seu plano dos próximos 90 dias").closest("article")!;
    await user.click(within(publishedCard).getByRole("button", { name: "Imprimir / Salvar PDF" }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    const area = printArea();
    expect(within(area).getByText("Minha Clínica")).toBeInTheDocument();
    expect(within(area).getByText("Maria Souza")).toBeInTheDocument();
    expect(within(area).getByText("Seu plano dos próximos 90 dias")).toBeInTheDocument();
    expect(within(area).getByText(/Sua energia melhorou/)).toBeInTheDocument();
    expect(within(area).getByText(/3 caminhadas por semana/)).toBeInTheDocument();
    expect(within(area).getAllByText(/Dra\. Helena Médica/).length).toBeGreaterThan(0);
    expect(within(area).getByText("Documento gerado pelo sistema · Minha Clínica")).toBeInTheDocument();
    print.mockRestore();
  });
});

describe("patient portal", () => {
  it("shows only published reports and signed prescriptions, escalates check-in and toggles consent", async () => {
    signIn("patient");
    nav.pathname = "/portal";
    renderWithProviders(<PatientPortalPage />);
    const user = userEvent.setup();

    expect(await screen.findByRole("heading", { name: "Meu portal" })).toBeInTheDocument();
    expect(await screen.findByText("Seu plano dos próximos 90 dias")).toBeInTheDocument();
    expect(screen.queryByText("Rascunho interno")).not.toBeInTheDocument();
    expect(screen.getByText("Vitamina D")).toBeInTheDocument();
    expect(screen.getByText("qr-8f2c1a9e")).toBeInTheDocument();

    // clinical check-in escalates to the doctor
    await user.selectOptions(screen.getByLabelText("Energia"), "1");
    await user.selectOptions(screen.getByLabelText("Estresse"), "5");
    await user.click(screen.getByRole("button", { name: "Enviar check-in" }));
    expect(await screen.findByText(/já encaminhamos ao seu médico/)).toBeInTheDocument();
    expect(clinicalDb.alerts).toHaveLength(2);

    // administrative note goes to reception instead
    await user.selectOptions(screen.getByLabelText("Energia"), "4");
    await user.selectOptions(screen.getByLabelText("Estresse"), "2");
    await user.type(screen.getByLabelText("Alguma observação? (opcional)"), "Preciso remarcar a consulta");
    await user.click(screen.getByRole("button", { name: "Enviar check-in" }));
    expect(await screen.findByText(/encaminhado à recepção/)).toBeInTheDocument();

    // granular consent: voice/AI starts revoked and can be granted
    const voice = screen.getByRole("switch", { name: "Gravação e uso da voz pela IA" });
    expect(voice).not.toBeChecked();
    await user.click(voice);
    await waitFor(() => expect(screen.getByRole("switch", { name: "Gravação e uso da voz pela IA" })).toBeChecked());
  });

  it("lists exam attachments and sends an exam with a photo from the portal", async () => {
    signIn("patient");
    nav.pathname = "/portal";
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:patient-attachment") });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
    renderWithProviders(<PatientPortalPage />);
    const user = userEvent.setup();

    const attachment = await screen.findByRole("button", { name: "hemograma.pdf" });
    await user.click(attachment);
    await waitFor(() => expect(open).toHaveBeenCalledWith("blob:patient-attachment", "_blank", "noopener"));

    await user.type(screen.getByLabelText("Laboratório"), "Lab Portal");
    await user.upload(screen.getByLabelText("Documento ou foto"), new File(["png"], "exame-paciente.png", { type: "image/png" }));
    await user.click(screen.getByRole("button", { name: "Enviar exame" }));
    expect(await screen.findByRole("button", { name: "exame-paciente.png" })).toBeInTheDocument();
    expect(screen.getByText(/Lab Portal/)).toBeInTheDocument();
    open.mockRestore();
  });

  it("prints a published report from the patient portal", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    signIn("patient");
    nav.pathname = "/portal";
    renderWithProviders(<PatientPortalPage />);
    const user = userEvent.setup();

    const reportCard = (await screen.findByText("Seu plano dos próximos 90 dias")).closest("article")!;
    await user.click(within(reportCard).getByRole("button", { name: "Imprimir / Salvar PDF" }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    const area = printArea();
    expect(within(area).getByText("Minha Clínica")).toBeInTheDocument();
    expect(within(area).getByText("Paulo Paciente")).toBeInTheDocument();
    expect(within(area).getByText("Seu plano dos próximos 90 dias")).toBeInTheDocument();
    expect(within(area).getByText(/Sua energia melhorou/)).toBeInTheDocument();
    expect(within(area).getByText(/3 caminhadas por semana/)).toBeInTheDocument();
    expect(within(area).queryByText("Rascunho interno")).not.toBeInTheDocument();
    expect(within(area).getByText("Documento gerado pelo sistema · Minha Clínica")).toBeInTheDocument();
    print.mockRestore();
  });

  it("does not let a patient open the reception agenda", async () => {
    signIn("patient");
    nav.pathname = "/agenda";
    renderWithProviders(<AgendaPage />);
    expect(await screen.findByText("Acesso restrito")).toBeInTheDocument();
  });
});

describe("reception agenda", () => {
  it("schedules with the default duration, sends the anamnesis link and resolves administrative alerts", async () => {
    signIn("agent");
    nav.pathname = "/agenda";
    renderWithProviders(<AgendaPage />);
    const user = userEvent.setup();

    expect(await screen.findByRole("heading", { name: "Agenda" })).toBeInTheDocument();
    expect(await screen.findByText("João Lima", { selector: "td" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Prontuário SOAP" })).not.toBeInTheDocument();

    const form = screen.getByRole("heading", { name: "Consultas" }).closest("section")!;
    await user.selectOptions(within(form).getByLabelText("Paciente"), "p-0001");
    await user.type(within(form).getByLabelText("Data e hora"), "2026-12-30T10:00");
    await user.click(within(form).getByRole("button", { name: "Agendar" }));
    expect(await within(form).findByText("90 min")).toBeInTheDocument();
    expect(within(form).getAllByText("Maria Souza").length).toBeGreaterThanOrEqual(2);

    // anamnesis link: status only, no answers
    const anamnesis = screen.getByRole("heading", { name: "Anamnese pré-consulta" }).closest("section")!;
    await user.selectOptions(within(anamnesis).getByLabelText("Paciente"), "p-0003");
    await user.click(within(anamnesis).getByRole("button", { name: "Gerar link" }));
    expect(await within(anamnesis).findByText(/^\/anamnese\//)).toBeInTheDocument();
    expect(within(anamnesis).getByText("Pendente")).toBeInTheDocument();

    // administrative alert only
    const alerts = screen.getByRole("heading", { name: "Alertas administrativos dos check-ins" }).closest("section")!;
    expect(await within(alerts).findByText(/Pediu para remarcar a consulta/)).toBeInTheDocument();
    await user.click(within(alerts).getByRole("button", { name: "Resolver" }));
    expect(await within(alerts).findByText("Nenhum alerta pendente.")).toBeInTheDocument();
  });
});
