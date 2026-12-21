import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AiChatPage } from "@/features/ai-chat/ai-chat-page";
import { TeamChatPage } from "@/features/care-chat/team-chat-page";
import { PatientPortalPage } from "@/features/patient/patient-page";
import { ProfessionalSignup } from "@/features/professionals/professional-signup";
import { UsersPage } from "@/features/users/users-page";
import { MOCK_TENANT_ID } from "@/mocks/fixtures";
import { renderWithProviders, signIn } from "@/test/utils";

const nav = vi.hoisted(() => ({ pathname: "/users" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => nav.pathname,
  useParams: () => ({}),
}));

describe("professional registration", () => {
  it("public signup sends the request to the chosen clinic and waits for the manager", async () => {
    renderWithProviders(<ProfessionalSignup />);
    const user = userEvent.setup();
    expect(await screen.findByRole("heading", { name: "Cadastro de profissional" })).toBeInTheDocument();
    await screen.findByRole("option", { name: "Empresa Demo" });
    await user.selectOptions(screen.getByLabelText("Instituição (clínica)"), MOCK_TENANT_ID);
    await user.type(screen.getByLabelText("Nome completo"), "Dra. Bia Fisio");
    await user.type(screen.getByLabelText("E-mail"), "bia.fisio@clinica.test");
    await user.selectOptions(screen.getByLabelText("Especialidade"), "physiotherapist");
    await user.type(screen.getByLabelText("Registro profissional"), "CREFITO-55555");
    await user.type(screen.getByLabelText("Senha"), "Fisio-Pass-2026!");
    await user.click(screen.getByRole("button", { name: "Enviar cadastro" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/aguarde a liberação do gestor/i);
  });

  it("manager releases the pending physiotherapist in the admin Users screen", async () => {
    signIn("admin");
    nav.pathname = "/users";
    renderWithProviders(<UsersPage />);
    const user = userEvent.setup();
    expect(await screen.findByRole("heading", { name: "Cadastros de profissionais aguardando liberação" })).toBeInTheDocument();
    const pendingName = await screen.findByText("Dra. Fisio Demo");
    expect(pendingName.closest("li")).toHaveTextContent("CREFITO-12345");
    await user.click(screen.getByRole("button", { name: "Liberar cadastro" }));
    await waitFor(async () => {
      const row = (await screen.findByText("Dra. Fisio Demo")).closest("tr");
      expect(row).toHaveTextContent("Fisioterapeuta");
    });
    expect(await screen.findByText("Nenhum cadastro pendente.")).toBeInTheDocument();
  });
});

describe("AI chat trained on the clinic database", () => {
  it("lets the manager ask questions and shows the answer with follow-ups", async () => {
    signIn("manager");
    nav.pathname = "/ai-chat";
    renderWithProviders(<AiChatPage />);
    const user = userEvent.setup();
    expect(await screen.findByRole("heading", { name: "Assistente IA da clínica" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Pergunta para a IA"), "Quantos profissionais ativos temos?");
    await user.click(screen.getByRole("button", { name: "Perguntar" }));
    expect(await screen.findByText(/3 profissionais clínicos ativos/)).toBeInTheDocument();
    expect(screen.getAllByText("Quantos profissionais ativos temos?").some((el) => el.closest("li"))).toBe(true);
    expect(await screen.findByRole("button", { name: "Quantas consultas esta semana?" })).toBeInTheDocument();
    expect(screen.getByText(/Fontes usadas no resumo: equipe ativa/)).toBeInTheDocument();
  });

  it("is not available to reception agents", async () => {
    signIn("agent");
    nav.pathname = "/ai-chat";
    renderWithProviders(<AiChatPage />);
    expect(await screen.findByText("Acesso restrito")).toBeInTheDocument();
  });
});

describe("patient <-> team chat", () => {
  it("lets the patient send a message from the portal", async () => {
    signIn("patient");
    nav.pathname = "/portal";
    renderWithProviders(<PatientPortalPage />);
    const user = userEvent.setup();
    expect(await screen.findByText("Olá! Posso remarcar minha consulta de retorno?")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Mensagem para a equipe"), "Estou com dor de cabeça desde ontem");
    await user.click(screen.getByRole("button", { name: "Enviar mensagem" }));
    expect(await screen.findByText("Estou com dor de cabeça desde ontem")).toBeInTheDocument();
  });

  it("shows the thread to the team, drafts an AI suggestion and replies", async () => {
    signIn("agent");
    nav.pathname = "/messages";
    renderWithProviders(<TeamChatPage />);
    const user = userEvent.setup();
    expect(await screen.findByRole("heading", { name: "Mensagens dos pacientes" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /Maria Souza/ })).toBeInTheDocument();
    expect(await screen.findByText("Olá! Posso remarcar minha consulta de retorno?")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Sugerir resposta com IA" }));
    const suggestion = await screen.findByRole("status");
    expect(suggestion).toHaveTextContent("Olá, Maria Souza! Recebemos sua mensagem");
    await user.click(within(suggestion).getByRole("button", { name: "Usar sugestão" }));
    expect(screen.getByLabelText("Resposta para o paciente")).toHaveValue("Olá, Maria Souza! Recebemos sua mensagem e a equipe já vai te ajudar com isso.");
    await user.click(screen.getByRole("button", { name: "Responder" }));
    await waitFor(() => expect(screen.getAllByText(/Recebemos sua mensagem e a equipe já vai te ajudar/).length).toBeGreaterThanOrEqual(2));
  });

  it("is restricted to the care team (patients cannot open it)", async () => {
    signIn("patient");
    nav.pathname = "/messages";
    renderWithProviders(<TeamChatPage />);
    expect(await screen.findByText("Acesso restrito")).toBeInTheDocument();
  });
});
