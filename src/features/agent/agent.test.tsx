import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { mockDb } from "@/mocks/db";
import { renderWithProviders, signIn } from "@/test/utils";

import { AgentPage } from "./agent-page";
import { agentFormSchema, criterionKey, toProfileInput } from "./schema";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/agent",
  useParams: () => ({}),
}));

describe("agent profile mapping", () => {
  it("rejects weights above 100 and keeps other profile fields", () => {
    const handoffTriggers = { lead_requested_human: true, out_of_policy_negotiation: true, complaint_or_sensitive: true, knowledge_gap: true };
    const base = { personaName: "Ana", tone: "direto", conversationGoal: "", handoffThreshold: 70, handoffTriggers };
    const over = { ...base, criteria: [{ field: "a", label: "A", description: "", weight: 60 }, { field: "", label: "B", description: "", weight: 50 }] };
    expect(agentFormSchema.safeParse(over).success).toBe(false);

    const profile = mockDb.agent.profiles[0]!.profile;
    const input = toProfileInput(profile, {
      ...base,
      criteria: [
        { field: "city", label: "Cidade", description: "", weight: 40 },
        { field: "", label: "Cidade", description: "Pergunta", weight: 10 },
      ],
    });
    expect(input.companyName).toBe(profile.companyName);
    expect(input.persona).toMatchObject({ name: "Ana", tone: "direto" });
    expect(input.qualificationCriteria?.map((item) => item.field)).toEqual(["city", "cidade"]);
    expect(criterionKey("Cidade", ["cidade"])).toBe("cidade_2");
  });
});

describe("agent page", () => {
  it("saves a new profile version and the handoff threshold (admin)", async () => {
    signIn("admin");
    renderWithProviders(<AgentPage />);
    const user = userEvent.setup();

    const name = await screen.findByLabelText("Nome do assistente");
    await user.clear(name);
    await user.type(name, "Luz");
    await user.click(screen.getByRole("button", { name: "Direto" }));
    await user.click(screen.getByRole("button", { name: "Adicionar critério" }));
    await user.type(screen.getByLabelText("Critério 6"), "Tem telhado livre");
    await user.click(screen.getByRole("checkbox", { name: /Reclamação ou irritação/ }));
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    // Weights already sum 100: the new criterion has weight 0, so it saves.
    await waitFor(() => expect(mockDb.agent.profiles.find((item) => item.isActive)?.version).toBe(13));
    const saved = mockDb.agent.profiles.find((item) => item.isActive)!.profile;
    expect(saved.persona).toMatchObject({ name: "Luz", tone: "direto" });
    expect(saved.qualificationCriteria.at(-1)).toMatchObject({ label: "Tem telhado livre", field: "tem_telhado_livre" });
    expect(await screen.findByText(/Prompt versão 13/)).toBeInTheDocument();
    expect(mockDb.agent.settings.handoffTriggers.complaint_or_sensitive).toBe(false);
  });

  it("blocks saving when the weights pass 100", async () => {
    signIn("manager");
    renderWithProviders(<AgentPage />);
    const user = userEvent.setup();
    const weight = await screen.findByLabelText("Peso do critério 1");
    await user.clear(weight);
    await user.type(weight, "90");
    expect(screen.getByText("Soma dos pesos: 160/100")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Salvar alterações" }));
    expect(await screen.findByText("A soma dos pesos não pode passar de 100.")).toBeInTheDocument();
    expect(mockDb.agent.profiles).toHaveLength(1);
    // Managers cannot change the threshold (admin only in the API).
    expect(screen.getByLabelText("Score mínimo para transferir")).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: /Reclamação ou irritação/ })).toBeDisabled();
  });

  it("tests with 10% of conversations and ends the test", async () => {
    signIn("manager");
    renderWithProviders(<AgentPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Testar com 10% das conversas" }));
    expect(await screen.findByText("Versão 13 em teste em 10% das conversas.")).toBeInTheDocument();
    expect(mockDb.agent.profiles.find((item) => item.isActive)?.version).toBe(12);
    await user.click(screen.getByRole("button", { name: "Encerrar teste" }));
    await waitFor(() => expect(screen.queryByText(/em teste em 10%/)).not.toBeInTheDocument());
    expect(mockDb.agent.canary).toBeNull();
  });

  it("runs a test conversation without sending WhatsApp messages", async () => {
    signIn("manager");
    renderWithProviders(<AgentPage />);
    const user = userEvent.setup();
    const sent = mockDb.messages.length;
    await user.type(await screen.findByLabelText("Mensagem de teste do lead"), "Vocês fazem em apartamento?{Enter}");
    const log = screen.getByRole("log", { name: "Conversa de teste" });
    expect(await within(log).findByText(/posso te fazer duas perguntas/)).toBeInTheDocument();
    expect(mockDb.messages.length).toBe(sent);
  });
});
