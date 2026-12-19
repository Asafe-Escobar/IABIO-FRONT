import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { api } from "@/lib/api";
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

  it("uploads a file as a new document", async () => {
    // jsdom File bytes cannot go through fetch in Vitest: stub the call and check the multipart body.
    const now = new Date().toISOString();
    const post = vi.spyOn(api, "POST").mockImplementation((async (path: string, init: { body: FormData }) => {
      const file = init.body.get("file") as File;
      const doc = { id: "up-1", title: file.name, content: "", sourceUrl: null, active: true, createdAt: now, updatedAt: now };
      mockDb.knowledgeDocs.unshift(doc);
      return { data: path === "/v1/knowledge-docs/upload" ? doc : undefined, response: new Response(null, { status: 201 }) };
    }) as never);
    signIn("manager");
    renderWithProviders(<KnowledgeBase />);
    const user = userEvent.setup();
    await screen.findByText("Tabela de preços");
    const file = new File(["Atendemos Fortaleza e Caucaia."], "cidades.txt", { type: "text/plain" });
    await user.upload(screen.getByLabelText("Arquivo para a base de conhecimento"), file);
    expect(await screen.findByText("cidades.txt")).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith("/v1/knowledge-docs/upload", expect.objectContaining({ body: expect.any(FormData) }));
    post.mockRestore();
  });
});
