import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { DashboardPage } from "@/features/dashboard/dashboard-page";
import { clinicalDb } from "@/mocks/clinical";
import { server } from "@/mocks/node";
import { registrationsDb } from "@/mocks/users";
import { renderWithProviders, signIn } from "@/test/utils";

const nav = vi.hoisted(() => ({ pathname: "/dashboard" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => nav.pathname,
  useParams: () => ({}),
}));

function kpiRegion(): HTMLElement {
  return screen.getByRole("region", { name: "Indicadores de hoje" });
}

function kpi(label: string): HTMLElement {
  const labelEl = within(kpiRegion()).getByText(label);
  return labelEl.parentElement as HTMLElement;
}

function sectionByHeading(name: string): HTMLElement {
  const heading = screen.getByRole("heading", { name });
  return heading.closest("section") as HTMLElement;
}

describe("day panel (/dashboard)", () => {
  it("shows the admin greeting, all KPI cards, today's agenda and links", async () => {
    signIn("admin");
    nav.pathname = "/dashboard";
    renderWithProviders(<DashboardPage />);

    expect(await screen.findByRole("heading", { name: /Ana/ })).toBeInTheDocument();
    expect(screen.getByText(/Painel do dia/)).toBeInTheDocument();

    for (const label of [
      "Consultas hoje",
      "Confirmadas",
      "Aguardando atendimento",
      "Alertas clínicos abertos",
      "Alertas administrativos",
      "Mensagens de pacientes",
      "Cadastros pendentes",
    ]) {
      expect(await within(kpiRegion()).findByText(label)).toBeInTheDocument();
    }
    await waitFor(() => expect(within(kpi("Consultas hoje")).getByText("2")).toBeInTheDocument());
    expect(within(kpi("Confirmadas")).getByText("1")).toBeInTheDocument();
    expect(within(kpi("Aguardando atendimento")).getByText("1")).toBeInTheDocument();
    expect(within(kpi("Alertas clínicos abertos")).getByText("1")).toBeInTheDocument();
    expect(within(kpi("Alertas administrativos")).getByText("1")).toBeInTheDocument();
    expect(within(kpi("Mensagens de pacientes")).getByText("1")).toBeInTheDocument();
    expect(within(kpi("Cadastros pendentes")).getByText("1")).toBeInTheDocument();

    const agenda = sectionByHeading("Agenda de hoje");
    expect(await within(agenda).findByText("Maria Souza")).toBeInTheDocument();
    expect(within(agenda).getByText("Ana Clara")).toBeInTheDocument();
    expect(within(agenda).getByText(/Retorno/)).toBeInTheDocument();
    expect(within(agenda).getByText(/Bioimpedância/)).toBeInTheDocument();
    // ordered by time: Maria (10:00) before Ana Clara (15:30)
    const agendaText = agenda.textContent ?? "";
    expect(agendaText.indexOf("Maria Souza")).toBeLessThan(agendaText.indexOf("Ana Clara"));
    expect(within(agenda).getAllByRole("link", { name: "Abrir Agenda" })[0]).toHaveAttribute("href", "/agenda");

    // quick shortcuts required by role
    expect(screen.getByRole("link", { name: "Novo paciente" })).toHaveAttribute("href", "/patients");
    expect(screen.getByRole("link", { name: "Agenda" })).toHaveAttribute("href", "/agenda");
    expect(screen.getByRole("link", { name: "Assistente IA" })).toHaveAttribute("href", "/ai-chat");
    expect(screen.getByRole("link", { name: "Relatórios" })).toHaveAttribute("href", "/reports");
  });

  it("updates appointment status from the day agenda (Confirmar, Compareceu, Faltou, Cancelar)", async () => {
    signIn("admin");
    nav.pathname = "/dashboard";
    renderWithProviders(<DashboardPage />);
    const user = userEvent.setup();
    const agenda = await screen.findByRole("heading", { name: "Agenda de hoje" }).then((h) => h.closest("section")!);
    await within(agenda).findByText("Ana Clara");

    const rowFor = (name: string) => within(agenda).getByText(name).closest("li")!;
    const anaRow = rowFor("Ana Clara");
    expect(within(anaRow).getByRole("button", { name: "Confirmar" })).toBeInTheDocument();
    expect(within(anaRow).getByRole("button", { name: "Compareceu" })).toBeInTheDocument();
    expect(within(anaRow).getByRole("button", { name: "Faltou" })).toBeInTheDocument();
    expect(within(anaRow).getByRole("button", { name: "Cancelar" })).toBeInTheDocument();

    await user.click(within(anaRow).getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(clinicalDb.appointments.find((a) => a.id === "ap-today-2")?.status).toBe("confirmed"));
    await waitFor(() => expect(within(rowFor("Ana Clara")).queryByRole("button", { name: "Confirmar" })).not.toBeInTheDocument());

    await user.click(within(rowFor("Ana Clara")).getByRole("button", { name: "Compareceu" }));
    await waitFor(() => expect(clinicalDb.appointments.find((a) => a.id === "ap-today-2")?.status).toBe("attended"));
    await waitFor(() => expect(within(rowFor("Ana Clara")).queryByRole("button", { name: "Compareceu" })).not.toBeInTheDocument());

    // Maria (confirmed) can be marked as no-show or cancelled
    const mariaRow = rowFor("Maria Souza");
    expect(within(mariaRow).queryByRole("button", { name: "Confirmar" })).not.toBeInTheDocument();
    await user.click(within(mariaRow).getByRole("button", { name: "Faltou" }));
    await waitFor(() => expect(clinicalDb.appointments.find((a) => a.id === "ap-today-1")?.status).toBe("no_show"));
  });

  it("cancels an appointment from the day agenda and removes it from today's active count", async () => {
    signIn("agent");
    nav.pathname = "/dashboard";
    renderWithProviders(<DashboardPage />);
    const user = userEvent.setup();
    const agenda = await screen.findByRole("heading", { name: "Agenda de hoje" }).then((h) => h.closest("section")!);
    await within(agenda).findByText("Ana Clara");
    const mariaRow = within(agenda).getByText("Maria Souza").closest("li")!;
    await user.click(within(mariaRow).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(clinicalDb.appointments.find((a) => a.id === "ap-today-1")?.status).toBe("cancelled"));
    await waitFor(() => expect(within(agenda).queryByText("Maria Souza")).not.toBeInTheDocument());
  });

  it("handles clinical and administrative alerts, patient messages and pending registrations", async () => {
    signIn("admin");
    nav.pathname = "/dashboard";
    renderWithProviders(<DashboardPage />);
    const user = userEvent.setup();

    const clinical = await screen.findByRole("heading", { name: "Alertas clínicos" }).then((h) => h.closest("section")!);
    expect(await within(clinical).findByText(/Semana puxada, treinos falharam/)).toBeInTheDocument();
    await user.click(within(clinical).getByRole("button", { name: "Marcar como tratado" }));
    await waitFor(() => expect(clinicalDb.alerts[0]?.handledAt).not.toBeNull());
    expect(await within(clinical).findByText("Nenhum alerta clínico aberto")).toBeInTheDocument();

    const admin = sectionByHeading("Alertas administrativos");
    expect(await within(admin).findByText(/Pediu para remarcar a consulta/)).toBeInTheDocument();
    await user.click(within(admin).getByRole("button", { name: "Resolver" }));
    await waitFor(() => expect(clinicalDb.adminAlerts[0]?.handledAt).not.toBeNull());
    expect(await within(admin).findByText("Nenhum alerta administrativo pendente")).toBeInTheDocument();

    const messages = sectionByHeading("Mensagens de pacientes");
    expect(await within(messages).findByText("Olá! Posso remarcar minha consulta de retorno?")).toBeInTheDocument();
    expect(within(messages).getByRole("link", { name: /Maria Souza/ })).toHaveAttribute("href", "/messages");
    expect(within(messages).getByRole("link", { name: "Abrir mensagens" })).toHaveAttribute("href", "/messages");

    const registrations = sectionByHeading("Cadastros de profissionais pendentes");
    expect(await within(registrations).findByText("Dra. Fisio Demo")).toBeInTheDocument();
    expect(within(registrations).getByRole("link", { name: "Gerenciar em Usuários" })).toHaveAttribute("href", "/users");
    await user.click(within(registrations).getByRole("button", { name: "Liberar cadastro" }));
    await waitFor(() => expect(registrationsDb[0]?.status).toBe("approved"));
    expect(await within(registrations).findByText("Nenhum cadastro pendente")).toBeInTheDocument();
  });

  it("limits KPIs, sections and shortcuts by role (agent)", async () => {
    signIn("agent");
    nav.pathname = "/dashboard";
    renderWithProviders(<DashboardPage />);
    const user = userEvent.setup();

    expect(await screen.findByRole("heading", { name: /Bruna/ })).toBeInTheDocument();
    expect(await within(kpiRegion()).findByText("Consultas hoje")).toBeInTheDocument();
    expect(within(kpiRegion()).getByText("Alertas administrativos")).toBeInTheDocument();
    expect(within(kpiRegion()).getByText("Mensagens de pacientes")).toBeInTheDocument();
    expect(within(kpiRegion()).queryByText("Alertas clínicos abertos")).not.toBeInTheDocument();
    expect(within(kpiRegion()).queryByText("Cadastros pendentes")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Alertas clínicos" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Alertas administrativos" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Cadastros de profissionais pendentes" })).not.toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Novo paciente" })).toHaveAttribute("href", "/patients");
    expect(screen.getByRole("link", { name: "Agenda" })).toHaveAttribute("href", "/agenda");
    expect(screen.queryByRole("link", { name: "Assistente IA" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Relatórios" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Consultório" })).not.toBeInTheDocument();

    const agenda = sectionByHeading("Agenda de hoje");
    await within(agenda).findByText("Ana Clara");
    expect(within(agenda).getAllByRole("button", { name: "Cancelar" }).length).toBeGreaterThan(0);
    expect(user).toBeDefined();
  });

  it("shows the doctor agenda from clinical timelines without calling the commercial /v1/appointments route", async () => {
    let appointmentCalls = 0;
    server.use(
      http.get("http://api.test/v1/appointments", () => {
        appointmentCalls += 1;
        return HttpResponse.json({ items: [] });
      }),
    );
    signIn("doctor");
    nav.pathname = "/dashboard";
    renderWithProviders(<DashboardPage />);
    const user = userEvent.setup();

    expect(await screen.findByRole("heading", { name: /Helena/ })).toBeInTheDocument();
    expect(await within(kpiRegion()).findByText("Alertas clínicos abertos")).toBeInTheDocument();
    await waitFor(() => expect(within(kpi("Consultas hoje")).getByText("2")).toBeInTheDocument());
    expect(within(kpi("Confirmadas")).getByText("1")).toBeInTheDocument();
    expect(within(kpi("Aguardando atendimento")).getByText("1")).toBeInTheDocument();
    expect(within(kpiRegion()).queryByText("Alertas administrativos")).not.toBeInTheDocument();
    expect(within(kpiRegion()).queryByText("Cadastros pendentes")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Alertas administrativos" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Cadastros de profissionais pendentes" })).not.toBeInTheDocument();

    const agenda = sectionByHeading("Agenda de hoje");
    expect(await within(agenda).findByText("Maria Souza")).toBeInTheDocument();
    expect(within(agenda).getByText("Ana Clara")).toBeInTheDocument();
    expect(within(agenda).getByText(/Retorno/)).toBeInTheDocument();
    expect(within(agenda).getByText(/Bioimpedância/)).toBeInTheDocument();
    // doctors cannot PATCH commercial appointments: the agenda is read-only here
    expect(within(agenda).queryByRole("button", { name: "Confirmar" })).not.toBeInTheDocument();
    expect(within(agenda).queryByRole("button", { name: "Cancelar" })).not.toBeInTheDocument();
    expect(within(agenda).getByRole("link", { name: "Abrir Consultório" })).toHaveAttribute("href", "/clinical");

    // clinical alerts still actionable
    const clinical = sectionByHeading("Alertas clínicos");
    expect(await within(clinical).findByText(/Semana puxada, treinos falharam/)).toBeInTheDocument();
    await user.click(within(clinical).getByRole("button", { name: "Marcar como tratado" }));
    await waitFor(() => expect(clinicalDb.alerts[0]?.handledAt).not.toBeNull());

    // messages visible; shortcuts restricted to doctor permissions
    expect(await within(sectionByHeading("Mensagens de pacientes")).findByText("Olá! Posso remarcar minha consulta de retorno?")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Novo paciente" })).toHaveAttribute("href", "/patients");
    expect(screen.getByRole("link", { name: "Consultório" })).toHaveAttribute("href", "/clinical");
    expect(screen.getByRole("link", { name: "Mensagens" })).toHaveAttribute("href", "/messages");
    expect(screen.queryByRole("link", { name: "Agenda" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Assistente IA" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Relatórios" })).not.toBeInTheDocument();

    expect(appointmentCalls).toBe(0);
  });

  it("shows manager KPI cards without clinical alerts (manager is not clinical)", async () => {
    signIn("manager");
    nav.pathname = "/dashboard";
    renderWithProviders(<DashboardPage />);
    expect(await screen.findByRole("heading", { name: /Gustavo/ })).toBeInTheDocument();
    expect(await within(kpiRegion()).findByText("Cadastros pendentes")).toBeInTheDocument();
    expect(within(kpiRegion()).getByText("Alertas administrativos")).toBeInTheDocument();
    expect(within(kpiRegion()).queryByText("Alertas clínicos abertos")).not.toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Assistente IA" })).toHaveAttribute("href", "/ai-chat");
    expect(screen.getByRole("link", { name: "Relatórios" })).toHaveAttribute("href", "/reports");
  });

  it("shows attractive empty states with CTAs when there is nothing today", async () => {
    clinicalDb.appointments = [];
    clinicalDb.alerts = [];
    clinicalDb.adminAlerts = [];
    clinicalDb.careMessages = [];
    registrationsDb.length = 0;
    signIn("manager");
    nav.pathname = "/dashboard";
    renderWithProviders(<DashboardPage />);

    expect(await screen.findByText("Nenhuma consulta hoje")).toBeInTheDocument();
    expect(within(sectionByHeading("Agenda de hoje")).getAllByRole("link", { name: "Abrir Agenda" })[0]).toHaveAttribute("href", "/agenda");
    expect(await screen.findByText("Nenhum alerta administrativo pendente")).toBeInTheDocument();
    expect(within(sectionByHeading("Alertas administrativos")).getByRole("link", { name: "Abrir Agenda" })).toHaveAttribute("href", "/agenda");
    expect(await screen.findByText("Sem mensagens de pacientes")).toBeInTheDocument();
    expect(within(sectionByHeading("Mensagens de pacientes")).getAllByRole("link", { name: "Abrir mensagens" })[0]).toHaveAttribute("href", "/messages");
    expect(await screen.findByText("Nenhum cadastro pendente")).toBeInTheDocument();
    expect(within(sectionByHeading("Cadastros de profissionais pendentes")).getByRole("link", { name: "Abrir Usuários" })).toHaveAttribute("href", "/users");
  });

  it("blocks the patient portal profile from the day panel", async () => {
    signIn("patient");
    nav.pathname = "/dashboard";
    renderWithProviders(<DashboardPage />);
    expect(await screen.findByText("Acesso restrito")).toBeInTheDocument();
  });
});
