import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AuthProvider } from "@/lib/auth/auth-provider";
import { RealtimeProvider } from "@/lib/realtime/realtime-provider";
import type { RealtimeSocket } from "@/lib/realtime/socket";
import { mockDb } from "@/mocks/db";
import { FakeSocket } from "@/test/fake-socket";
import { createTestQueryClient, signIn } from "@/test/utils";

import { PipelineBoard } from "./pipeline-board";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/pipeline",
  useParams: () => ({}),
}));

function renderBoard() {
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <AuthProvider>
        <RealtimeProvider url="http://api.test" disabled={false} createSocket={() => new FakeSocket() as unknown as RealtimeSocket}>
          <PipelineBoard />
        </RealtimeProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe("pipeline", () => {
  it("shows stats and stage columns with cards", async () => {
    signIn("manager");
    renderBoard();
    expect(await screen.findByText("Mariana Costa")).toBeInTheDocument();
    expect(screen.getByText("Aguardando atendente")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /Em atendimento IA, 1 oportunidades/ })).toBeInTheDocument();
  });

  it("asks for a reason before moving to Perdido and moves the card", async () => {
    signIn("manager");
    const user = userEvent.setup();
    renderBoard();
    await user.click(await screen.findByRole("button", { name: "Mover Mariana Costa para outra etapa" }));
    await user.click(await screen.findByRole("menuitem", { name: "Perdido" }));

    const dialog = await screen.findByRole("alertdialog");
    const confirm = within(dialog).getByRole("button", { name: "Confirmar" });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByLabelText("Motivo"), "Sem orçamento");
    await user.click(confirm);

    await waitFor(() => {
      const moved = mockDb.opportunities.find((item) => item.stage === "LOST");
      expect(moved?.lostReason).toBe("Sem orçamento");
    });
    const lost = await screen.findByRole("region", { name: /Perdido, 1 oportunidades/ });
    expect(await within(lost).findByText("Mariana Costa")).toBeInTheDocument();
  });
});
