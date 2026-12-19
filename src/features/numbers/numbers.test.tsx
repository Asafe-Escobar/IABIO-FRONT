import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it, vi } from "vitest";

import { mockDb } from "@/mocks/db";
import { server } from "@/mocks/node";
import { renderWithProviders, signIn } from "@/test/utils";

import { percent, statusLabel, tierLabel, timeConnected } from "./format";
import { NumbersPage } from "./numbers-page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/numbers",
  useParams: () => ({}),
}));

describe("numbers format", () => {
  it("labels ramp tiers, rates and status like the design", () => {
    expect([tierLabel(0, 7), tierLabel(7, 14), tierLabel(14, 30), tierLabel(30, undefined)]).toEqual([
      "Semana 1",
      "Semana 2",
      "Semanas 3 e 4",
      "Após 1 mês",
    ]);
    expect(percent(0.34)).toBe("34%");
    expect(percent(0.004)).toBe("0,4%");
    expect(percent(null)).toBe("—");
    expect(timeConnected(45)).toBe("6 sem.");
    expect(timeConnected(5)).toBe("5 dias");
    const braked = mockDb.agent.instances.find((item) => item.healthStatus === "braked")!;
    expect(statusLabel(braked).label).toBe("Freado 50%");
  });
});

describe("numbers page", () => {
  it("shows the table, guard events and ramp, and pauses a number (admin)", async () => {
    signIn("admin");
    renderWithProviders(<NumbersPage />);
    const user = userEvent.setup();

    expect(await screen.findByText("Comercial 01")).toBeInTheDocument();
    expect(screen.getByText("Freado 50%")).toBeInTheDocument();
    expect(screen.getByText("Rampa · semana 1")).toBeInTheDocument();
    expect(screen.getByText("Fora do gateway")).toBeInTheDocument();
    expect(await screen.findByText(/34% sem resposta, acima do limite de 30%/)).toBeInTheDocument();
    expect(screen.getByText("Semanas 3 e 4")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Pausar Comercial 01" }));
    expect(await screen.findByRole("button", { name: "Retomar Comercial 01" })).toBeInTheDocument();
    expect(mockDb.agent.instances[0]!.healthStatus).toBe("paused");
  });

  it("filters guard events by number; managers cannot pause", async () => {
    signIn("manager");
    renderWithProviders(<NumbersPage />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Ver eventos" }));
    const events = screen.getByRole("region", { name: /Eventos do Number Guard/ });
    await waitFor(() => expect(within(events).queryByText(/queda de conexão/)).not.toBeInTheDocument());
    expect(within(events).getByText(/sem resposta/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Pausar/ })).not.toBeInTheDocument();
  });

  it("explains when the gateway is down (503)", async () => {
    server.use(
      http.get("http://api.test/v1/instances", () =>
        HttpResponse.json({ error: { code: "SERVICE_UNAVAILABLE", message: "Gateway fora", requestId: "x" } }, { status: 503 }),
      ),
    );
    signIn("manager");
    renderWithProviders(<NumbersPage />);
    expect(await screen.findByText("Gateway indisponível")).toBeInTheDocument();
  });
});
