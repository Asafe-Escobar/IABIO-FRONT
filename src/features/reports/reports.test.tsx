import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { renderWithProviders, signIn } from "@/test/utils";

import { formatDay, formatNumber, formatUsd, periodRange, presetDays } from "./format";
import { ReportsPage } from "./reports-page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/reports",
  useParams: () => ({}),
}));

describe("reports format", () => {
  it("formats pt-BR values and whole local days as the API period", () => {
    expect(formatNumber(182340)).toBe("182.340");
    expect(formatUsd(1.4823)).toMatch(/US\$\s?1,48/);
    expect(formatDay("2026-12-01")).toBe("01/12/2026");
    const period = periodRange("2026-12-01", "2026-12-07");
    expect(new Date(period.to).getTime() - new Date(period.from).getTime()).toBe(7 * 86_400_000);
    expect(presetDays(7, new Date(2026, 11, 21))).toEqual({ fromDay: "2026-12-15", toDay: "2026-12-21" });
  });
});

describe("reports page", () => {
  it("shows the period overview and refetches when the period changes", async () => {
    signIn("manager");
    renderWithProviders(<ReportsPage />);
    const user = userEvent.setup();

    expect(await screen.findByRole("heading", { name: "Relatórios" })).toBeInTheDocument();
    const month = presetDays(30);
    expect(await screen.findByText(`Período: ${formatDay(month.fromDay)} a ${formatDay(month.toDay)}`)).toBeInTheDocument();

    const messages = screen.getByRole("heading", { name: "Mensagens" }).closest("section")!;
    expect(within(messages).getByText("Recebidas (leads)").parentElement).toHaveTextContent("312");
    expect(within(messages).getByText("Enviadas (total)").parentElement).toHaveTextContent("480");
    expect(within(messages).getByText("Bloqueadas").parentElement).toHaveTextContent("2");

    const pipeline = screen.getByRole("heading", { name: "Pipeline por etapa" }).closest("section")!;
    expect(within(pipeline).getByText("Qualificado").parentElement).toHaveTextContent("9");
    expect(within(pipeline).getByText("Ganho").parentElement).toHaveTextContent("3");

    const ai = screen.getByRole("heading", { name: "Uso de IA" }).closest("section")!;
    expect(within(ai).getByText(/1,48/)).toBeInTheDocument();
    expect(within(ai).getByText("Tokens de entrada").parentElement).toHaveTextContent("182.340");

    expect(screen.getByText("Leads novos").parentElement).toHaveTextContent("27");
    expect(screen.getByText("Handoffs pendentes").parentElement).toHaveTextContent("3");

    await user.click(screen.getByRole("button", { name: "7 dias" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "7 dias" })).toHaveAttribute("aria-pressed", "true"));
    const week = presetDays(7);
    await waitFor(() => expect(screen.getByText(`Período: ${formatDay(week.fromDay)} a ${formatDay(week.toDay)}`)).toBeInTheDocument());
  });

  it("refuses a reversed custom range without calling the API", async () => {
    signIn("manager");
    renderWithProviders(<ReportsPage />);
    const user = userEvent.setup();
    await screen.findByText(/Período:/);
    const from = screen.getByLabelText("De");
    const to = screen.getByLabelText("Até");
    await user.clear(from);
    await user.type(from, "2026-12-20");
    await user.clear(to);
    await user.type(to, "2026-12-10");
    expect(await screen.findByText("A data inicial deve ser igual ou anterior à data final.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Mensagens" })).not.toBeInTheDocument();
  });

  it("denies access to agents", async () => {
    signIn("agent");
    renderWithProviders(<ReportsPage />);
    expect(await screen.findByText("Acesso restrito")).toBeInTheDocument();
  });
});
