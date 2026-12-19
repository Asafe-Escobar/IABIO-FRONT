import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { Message } from "@/lib/api/types";

import { MessageBubble } from "./message-bubble";

const message: Message = {
  id: "m1",
  conversationId: "c1",
  direction: "outbound",
  author: "human",
  authorUserId: "u1",
  type: "text",
  text: "Oi!",
  mediaUrl: null,
  transcription: null,
  deliveryStatus: "failed",
  failureReason: "meta_130497",
  waMessageId: null,
  createdAt: "2026-12-18T10:00:00.000Z",
};

describe("message bubble", () => {
  it("shows the gateway reason of a failed send instead of the pending clock", () => {
    render(<MessageBubble message={message} currentUserId="u1" />);
    expect(screen.getByText(/Falhou · A conta do WhatsApp não pode enviar.*\(meta_130497\)/)).toBeInTheDocument();
    expect(screen.queryByText("Na fila de envio")).not.toBeInTheDocument();
  });

  it("falls back to the raw code", () => {
    render(<MessageBubble message={{ ...message, deliveryStatus: "blocked", failureReason: "rate_window" }} currentUserId="u1" />);
    expect(screen.getByText(/Bloqueada pelas regras de envio · Motivo: rate_window/)).toBeInTheDocument();
  });
});
