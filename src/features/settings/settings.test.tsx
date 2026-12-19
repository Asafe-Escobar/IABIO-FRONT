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

  it("validates Claude-only models", async () => {
    signIn("admin");
    renderWithProviders(<Connectors />);
    const user = userEvent.setup();
    const card = (await screen.findByRole("heading", { name: "IA (Claude)" })).closest("article")!;
    await user.click(within(card).getByRole("button", { name: "Configurar" }));
    const dialog = await screen.findByRole("dialog");
    const model = within(dialog).getByLabelText("Modelo principal");
    await user.clear(model);
    await user.type(model, "gpt-5");
    await user.click(within(dialog).getByRole("button", { name: "Salvar" }));
    expect((await within(dialog).findAllByText("Use um modelo Claude (claude-…).")).length).toBeGreaterThan(0);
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
