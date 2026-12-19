import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { mockDb } from "@/mocks/db";
import { renderWithProviders, signIn } from "@/test/utils";

import { KnowledgeBase } from "./knowledge-base";
import { knowledgeDocSchema } from "./schema";

describe("knowledge doc schema", () => {
  it("requires title and content and accepts an empty or http(s) link", () => {
    expect(knowledgeDocSchema.safeParse({ title: " ", content: "x", sourceUrl: "", active: true }).success).toBe(false);
    expect(knowledgeDocSchema.safeParse({ title: "A", content: "x", sourceUrl: "ftp://x", active: true }).success).toBe(false);
    expect(knowledgeDocSchema.safeParse({ title: "A", content: "x", sourceUrl: "", active: true }).success).toBe(true);
  });
});

describe("knowledge base", () => {
  it("lists, validates, creates and deletes documents", async () => {
    signIn("manager");
    renderWithProviders(<KnowledgeBase />);
    const user = userEvent.setup();

    expect(await screen.findByText("Tabela de preços")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Adicionar" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Salvar" }));
    expect(await within(dialog).findByText("Informe um título.")).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText("Título"), "Convênios");
    await user.type(within(dialog).getByLabelText("Conteúdo"), "Aceitamos Unimed e Amil.");
    await user.click(within(dialog).getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Convênios")).toBeInTheDocument();
    expect(mockDb.knowledgeDocs.some((doc) => doc.title === "Convênios" && doc.sourceUrl === null)).toBe(true);

    await user.click(screen.getByRole("button", { name: "Excluir Convênios" }));
    await user.click(await screen.findByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(screen.queryByText("Convênios")).not.toBeInTheDocument());
  });
});
