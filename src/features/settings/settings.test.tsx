import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { mockDb } from "@/mocks/db";
import { renderWithProviders, signIn } from "@/test/utils";

import { Connectors } from "./connectors";
import { McpServers } from "./mcp-servers";

describe("connectors", () => {
  it("saves a secret without ever showing it back", async () => {
    signIn("admin");
    renderWithProviders(<Connectors />);
    const user = userEvent.setup();

    const card = (await screen.findByRole("heading", { name: "Transcrição de áudio" })).closest("article")!;
    await user.click(within(card).getByRole("button", { name: "Configurar" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Chave de API"), "dg-secret-1234");
    await user.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    const hint = mockDb.agent.integrations.find((item) => item.provider === "transcription")!.secrets[0]!;
    expect(hint).toMatchObject({ set: true, last4: "1234" });
    await user.click(within(card).getByRole("button", { name: "Configurar" }));
    const input = within(await screen.findByRole("dialog")).getByLabelText("Chave de API");
    expect(input).toHaveValue("");
    expect(input).toHaveAttribute("placeholder", "Definida (••••1234)");
    expect(document.body.textContent).not.toContain("dg-secret-1234");
  });

  it("accepts any model id and a custom API base URL, and clears the base URL", async () => {
    signIn("admin");
    renderWithProviders(<Connectors />);
    const user = userEvent.setup();
    const card = (await screen.findByRole("heading", { name: "IA (Anthropic)" })).closest("article")!;
    await user.click(within(card).getByRole("button", { name: "Configurar" }));
    const dialog = await screen.findByRole("dialog");
    const model = within(dialog).getByLabelText("Modelo principal");
    await user.clear(model);
    await user.type(model, "openrouter/anthropic/claude-sonnet");
    const base = within(dialog).getByLabelText("URL base da API (opcional)");
    await user.type(base, "ftp://invalido");
    await user.click(within(dialog).getByRole("button", { name: "Salvar" }));
    expect(await within(dialog).findByText(/URL http\(s\) válida/)).toBeInTheDocument();

    await user.clear(base);
    await user.type(base, "https://openrouter.ai/api/v1");
    await user.click(within(dialog).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const saved = mockDb.agent.integrations.find((item) => item.provider === "anthropic")!;
    expect(saved.config).toMatchObject({ mainModel: "openrouter/anthropic/claude-sonnet", baseUrl: "https://openrouter.ai/api/v1" });

    // Reopen and clear the field: sent as null so the connector goes back to the official API.
    await user.click(within(card).getByRole("button", { name: "Configurar" }));
    const reopened = await screen.findByRole("dialog");
    const reopenedBase = within(reopened).getByLabelText("URL base da API (opcional)");
    expect(reopenedBase).toHaveValue("https://openrouter.ai/api/v1");
    await user.clear(reopenedBase);
    await user.click(within(reopened).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(saved.config.baseUrl).toBeNull();
  });
});

describe("MCP servers", () => {
  it("registers a server, discovers tools (off by default) and turns one on in read mode", async () => {
    signIn("admin");
    renderWithProviders(<McpServers />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Novo servidor" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Nome"), "Agenda");
    await user.type(within(dialog).getByLabelText("URL"), "http://inseguro.test");
    await user.click(within(dialog).getByRole("button", { name: "Cadastrar" }));
    expect(await within(dialog).findByText(/HTTPS público/)).toBeInTheDocument();
    await user.clear(within(dialog).getByLabelText("URL"));
    await user.type(within(dialog).getByLabelText("URL"), "https://agenda.example.com/mcp");
    await user.click(within(dialog).getByRole("button", { name: "Cadastrar" }));

    await user.click(await screen.findByRole("button", { name: "Descobrir ferramentas" }));
    const toggle = await screen.findByRole("switch", { name: "Ligar consultar_horarios" });
    expect(toggle).not.toBeChecked();
    await user.selectOptions(screen.getByLabelText("Modo de consultar_horarios"), "read");
    await user.click(toggle);
    await waitFor(() => {
      const tool = mockDb.agent.mcpServers[0]!.tools.find((item) => item.name === "consultar_horarios")!;
      expect(tool).toMatchObject({ enabled: true, mode: "read" });
    });
  });
});
