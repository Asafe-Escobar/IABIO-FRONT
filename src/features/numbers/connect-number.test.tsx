import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AuthProvider } from "@/lib/auth/auth-provider";
import { RealtimeProvider } from "@/lib/realtime/realtime-provider";
import type { RealtimeSocket } from "@/lib/realtime/socket";
import { mockDb } from "@/mocks/db";
import { FakeSocket } from "@/test/fake-socket";
import { createTestQueryClient, signIn } from "@/test/utils";

import { ConnectNumber } from "./connect-number";

vi.mock("qrcode", () => ({ default: { toDataURL: vi.fn(async () => "data:image/png;base64,QR") } }));

function renderConnect() {
  const socket = new FakeSocket();
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <AuthProvider>
        <RealtimeProvider url="http://api.test" disabled={false} createSocket={() => socket as unknown as RealtimeSocket}>
          <ConnectNumber />
        </RealtimeProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
  return socket;
}

describe("connect number", () => {
  it("creates the number, shows the QR and finishes on instance.updated CONNECTED", async () => {
    signIn("admin");
    const socket = renderConnect();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Conectar número" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Nome do número (opcional)"), "Comercial 04");
    await user.click(within(dialog).getByRole("button", { name: "Gerar QR code" }));

    expect(await within(dialog).findByRole("img", { name: "QR code para conectar o WhatsApp" })).toHaveAttribute(
      "src",
      "data:image/png;base64,QR",
    );
    const created = mockDb.agent.instances.find((item) => item.label === "Comercial 04")!;
    expect(created.status).toBe("PAIRING");
    expect(within(dialog).getByText(/Expira em \d+ s/)).toBeInTheDocument();

    act(() => socket.emit("instance.updated", { id: created.id, status: "CONNECTED", label: "Comercial 04" }));
    expect(await within(dialog).findByText("Número conectado!")).toBeInTheDocument();
    expect(within(dialog).queryByRole("img")).not.toBeInTheDocument();
  });

  it("asks for the phone in E.164 for the pairing code", async () => {
    signIn("admin");
    renderConnect();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Conectar número" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("radio", { name: /Código de pareamento/ }));
    await user.type(within(dialog).getByLabelText("Número do WhatsApp"), "85999991234");
    await user.click(within(dialog).getByRole("button", { name: "Gerar código" }));
    expect(await within(dialog).findByText(/DDI e DDD/)).toBeInTheDocument();

    await user.clear(within(dialog).getByLabelText("Número do WhatsApp"));
    await user.type(within(dialog).getByLabelText("Número do WhatsApp"), "+55 85 99999-1234");
    await user.click(within(dialog).getByRole("button", { name: "Gerar código" }));
    expect(await within(dialog).findByText("ABCD-1234")).toBeInTheDocument();
    await waitFor(() => expect(mockDb.agent.instances.some((item) => item.status === "PAIRING")).toBe(true));
  });
});
