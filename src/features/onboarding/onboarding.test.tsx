import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { mockDb } from "@/mocks/db";
import { renderWithProviders, signIn } from "@/test/utils";

import { OnboardingPage } from "./onboarding-wizard";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/agent/onboarding",
  useParams: () => ({}),
}));

describe("brain form", () => {
  it("draws the steps from the API definition, shows what is missing and submits", async () => {
    signIn("manager");
    renderWithProviders(<OnboardingPage />);
    const user = userEvent.setup();

    expect(await screen.findByRole("heading", { name: "Empresa" })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Nome da empresa/), "Sol & Cia");
    await user.selectOptions(screen.getByLabelText(/Segmento/), "generic");
    await user.type(screen.getByLabelText(/Cidade/), "Belo Horizonte");
    await waitFor(() => expect(mockDb.agent.draft?.answers.company?.name).toBe("Sol & Cia"), { timeout: 3000 });

    // Jump to the last step and submit with Oferta and Persona still empty.
    await user.click(screen.getByRole("button", { name: /Materiais/ }));
    await user.click(screen.getByRole("button", { name: "Enviar formulário" }));
    expect(await screen.findByRole("heading", { name: "Oferta" })).toBeInTheDocument();
    expect(screen.getByText("Resposta obrigatória.")).toBeInTheDocument();
    expect(mockDb.agent.submissions).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Adicionar" }));
    await user.type(screen.getByLabelText(/^Nome/), "Kit 5 kWp");
    await user.click(screen.getByRole("button", { name: "Próxima etapa" }));
    await user.type(screen.getByLabelText(/Nome do assistente/), "Luz");
    for (const phrase of ["Oi!", "Claro, te explico."]) await user.type(screen.getByLabelText(/Frases de exemplo/), `${phrase}{Enter}`);
    expect(screen.getByText("2 de 3–5")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Próxima etapa" }));
    await user.click(screen.getByRole("button", { name: "Enviar formulário" }));
    expect(await screen.findByText("Adicione pelo menos 3 (faltam 1).")).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Frases de exemplo/), "Posso ajudar?{Enter}");
    expect(screen.getByText("3 de 3–5")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Próxima etapa" }));
    await user.click(screen.getByRole("checkbox", { name: "Tabela de preços" }));
    await user.click(screen.getByRole("button", { name: "Enviar formulário" }));

    await waitFor(() => expect(mockDb.agent.submissions).toHaveLength(1));
    const answers = mockDb.agent.submissions[0]!.answers;
    expect(answers.offer?.items).toEqual([{ name: "Kit 5 kWp" }]);
    expect(answers.materials?.files).toEqual([{ name: "Tabela de preços", ref: mockDb.knowledgeDocs[0]!.id }]);
    expect(await screen.findByText("Versão 1")).toBeInTheDocument();
  }, 15_000);
});
