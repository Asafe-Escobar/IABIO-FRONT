import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { Message } from "@/lib/api/types";
import { AuthProvider } from "@/lib/auth/auth-provider";
import { RealtimeProvider } from "@/lib/realtime/realtime-provider";
import type { RealtimeSocket } from "@/lib/realtime/socket";
import { mockDb } from "@/mocks/db";
import { FakeSocket } from "@/test/fake-socket";
import { createTestQueryClient, signIn } from "@/test/utils";

import { ConversationList } from "./components/conversation-list";
import { ConversationView } from "./components/conversation-view";
import { InboxProvider } from "./inbox-provider";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/inbox",
  useParams: () => ({}),
}));

function renderInbox(conversationId: string) {
  const socket = new FakeSocket();
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <AuthProvider>
        <RealtimeProvider url="http://api.test" disabled={false} createSocket={() => socket as unknown as RealtimeSocket}>
          <InboxProvider>
            <ConversationList selectedId={conversationId} filter="all" q="" />
            <ConversationView conversationId={conversationId} />
          </InboxProvider>
        </RealtimeProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
  return socket;
}

function conversationOf(name: string) {
  const contact = mockDb.contacts.find((item) => item.name === name)!;
  return mockDb.conversations.find((item) => item.contactId === contact.id)!;
}

describe("inbox", () => {
  it("takes over an AI conversation and sends a human message", async () => {
    signIn("agent");
    const conversation = conversationOf("Mariana Costa");
    renderInbox(conversation.id);
    const user = userEvent.setup();

    expect(await screen.findByRole("link", { name: /Mariana Costa/ })).toBeInTheDocument();
    expect((await screen.findAllByText(/Quer agendar avaliação/)).length).toBeGreaterThan(0); // AI summary
    expect(screen.queryByLabelText("Mensagem para o lead")).not.toBeInTheDocument();

    await user.click(await screen.findByRole("button", { name: "Assumir conversa" }));
    const input = await screen.findByLabelText("Mensagem para o lead");
    expect(conversation.status).toBe("human");

    await user.type(input, "Olá, Mariana!{Enter}");
    const log = await screen.findByRole("log", { name: "Mensagens" });
    expect(await within(log).findByText("Olá, Mariana!")).toBeInTheDocument();
    expect(mockDb.messages.some((m) => m.text === "Olá, Mariana!" && m.author === "human")).toBe(true);
    await waitFor(() => expect(input).toHaveValue(""));
  });

  it("blocks answering a lead owned by another attendant", async () => {
    signIn("agent");
    renderInbox(conversationOf("Carla Souza").id);
    expect(await screen.findByText(/Este lead está com outro atendente/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Mensagem para o lead")).not.toBeInTheDocument();
  });

  it("shows messages that arrive in realtime in the thread and the list", async () => {
    signIn("agent");
    const conversation = conversationOf("Mariana Costa");
    const socket = renderInbox(conversation.id);
    await screen.findByRole("log", { name: "Mensagens" });
    await screen.findByRole("link", { name: /Mariana Costa/ });

    const incoming: Message = {
      id: "rt-1",
      conversationId: conversation.id,
      direction: "inbound",
      author: "lead",
      authorUserId: null,
      type: "text",
      text: "Tem horário às 9h?",
      mediaUrl: null,
      transcription: null,
      deliveryStatus: "received",
      waMessageId: null,
      createdAt: new Date().toISOString(),
    };
    act(() => socket.emit("message.created", incoming));

    expect(await within(screen.getByRole("log", { name: "Mensagens" })).findByText("Tem horário às 9h?")).toBeInTheDocument();
    expect(await within(screen.getByRole("link", { name: /Mariana Costa/ })).findByText("Tem horário às 9h?")).toBeInTheDocument();
  });

  it("accepts a pending handoff from the queue", async () => {
    signIn("agent");
    const [conversationId] = [...mockDb.waiting];
    renderInbox(conversationId!);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Aceitar lead" }));
    expect(await screen.findByLabelText("Mensagem para o lead")).toBeInTheDocument();
    const conversation = mockDb.conversations.find((item) => item.id === conversationId)!;
    expect(conversation.status).toBe("human");
    expect(mockDb.waiting.has(conversationId!)).toBe(false);
  });

  it("transfers an AI conversation to the queue", async () => {
    signIn("agent");
    const conversation = conversationOf("Mariana Costa");
    renderInbox(conversation.id);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Transferir para atendente" }));
    await waitFor(() => expect(mockDb.waiting.has(conversation.id)).toBe(true));
    expect(await screen.findByRole("button", { name: "Aceitar lead" })).toBeInTheDocument();
  });

  it("puts the AI suggestion in the composer without sending", async () => {
    signIn("agent");
    const conversation = conversationOf("Mariana Costa");
    renderInbox(conversation.id);
    const user = userEvent.setup();
    const sent = mockDb.messages.length;

    await user.click(await screen.findByRole("button", { name: "Assumir conversa" }));
    await user.click(await screen.findByRole("button", { name: "Gerar" }));
    await user.click(await screen.findByRole("button", { name: "Usar resposta" }));
    expect(await screen.findByLabelText("Mensagem para o lead")).toHaveValue(
      "Oi, Mariana! Posso te ajudar com isso agora. Qual o melhor horário para conversarmos?",
    );
    expect(mockDb.messages.length).toBe(sent);
  });
});
