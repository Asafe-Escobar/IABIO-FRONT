import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AgendaPage } from "@/features/agenda/agenda-page";
import { api, unwrap } from "@/lib/api";
import { clinicalDb } from "@/mocks/clinical";
import { renderWithProviders, signIn } from "@/test/utils";

const nav = vi.hoisted(() => ({ pathname: "/agenda" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => nav.pathname,
  useParams: () => ({}),
}));

const HELENA = "3e0b4c5d-6f7a-4b8c-9d2e-3f4a5b6c7d8e";
const RAFAEL = "5a2d4c6e-8b9f-4d1a-9e3b-6c7d8e9f0a1b";

function localDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function openAgenda() {
  signIn("agent");
  nav.pathname = "/agenda";
  renderWithProviders(<AgendaPage />);
  await screen.findByRole("heading", { name: "Agenda" });
  await screen.findByText("João Lima", { selector: "td" });
  return userEvent.setup();
}

describe("agenda improvements", () => {
  it("groups appointments by day, filters by professional and applies quick status actions", async () => {
    const user = await openAgenda();
    const list = screen.getByRole("heading", { name: "Consultas" }).closest("section")!;

    // grouped by day: today and tomorrow headers exist
    expect(within(list).getByRole("heading", { name: /Hoje ·/ })).toBeInTheDocument();
    expect(within(list).getByRole("heading", { name: /Amanhã ·/ })).toBeInTheDocument();
    expect(within(list).getAllByText(/consulta/).length).toBeGreaterThan(0);

    // filter by professional
    const filter = within(list).getByLabelText("Filtrar por profissional");
    await user.selectOptions(filter, RAFAEL);
    expect(within(list).getByText("Nenhuma consulta para este profissional.")).toBeInTheDocument();
    await user.selectOptions(filter, HELENA);
    expect(within(list).getByText("Ana Clara", { selector: "td" })).toBeInTheDocument();
    await user.selectOptions(filter, "");
    expect(within(list).getByText("João Lima", { selector: "td" })).toBeInTheDocument();

    // quick actions on today's scheduled appointment
    const rowFor = (name: string) => within(list).getByText(name, { selector: "td" }).closest("tr")!;
    const anaRow = rowFor("Ana Clara");
    expect(within(anaRow).getByRole("button", { name: "Confirmar" })).toBeInTheDocument();
    expect(within(anaRow).getByRole("button", { name: "Compareceu" })).toBeInTheDocument();
    expect(within(anaRow).getByRole("button", { name: "Faltou" })).toBeInTheDocument();
    expect(within(anaRow).getByRole("button", { name: "Cancelar" })).toBeInTheDocument();

    await user.click(within(anaRow).getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(clinicalDb.appointments.find((a) => a.id === "ap-today-2")?.status).toBe("confirmed"));
    await waitFor(() => expect(within(rowFor("Ana Clara")).getByText("Confirmada")).toBeInTheDocument());

    // confirmed row no longer offers Confirmar, but offers attended/no-show/cancel
    const confirmedRow = rowFor("Ana Clara");
    expect(within(confirmedRow).queryByRole("button", { name: "Confirmar" })).not.toBeInTheDocument();
    await user.click(within(confirmedRow).getByRole("button", { name: "Faltou" }));
    await waitFor(() => expect(clinicalDb.appointments.find((a) => a.id === "ap-today-2")?.status).toBe("no_show"));
    await waitFor(() => expect(within(rowFor("Ana Clara")).getByText("Faltou", { selector: "span" })).toBeInTheDocument());

    // future appointment (João) can be cancelled too
    const joaoRow = rowFor("João Lima");
    await user.click(within(joaoRow).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(clinicalDb.appointments.find((a) => a.id === "ap-2")?.status).toBe("cancelled"));
    await waitFor(() => expect(within(rowFor("João Lima")).getByText("Cancelada")).toBeInTheDocument());
  });

  it("mirrors the API conflict rule: only scheduled/confirmed appointments block a doctor's slot", async () => {
    signIn("agent");
    const occupied = clinicalDb.appointments.find((a) => a.id === "ap-today-1")!; // confirmed, 10:00, Helena
    const other = clinicalDb.appointments.find((a) => a.id === "ap-2")!;

    // PATCH into a confirmed slot → 409
    await expect(
      unwrap(
        api.PATCH("/v1/appointments/{id}", {
          params: { path: { id: other.id } },
          body: { scheduledAt: occupied.scheduledAt, durationMinutes: 40, doctorUserId: HELENA, status: "scheduled" },
        }),
      ),
    ).rejects.toMatchObject({ status: 409, code: "CONFLICT", message: "Profissional já tem consulta nesse horário" });

    // attended/no_show/cancelled appointments never block a PATCH into the same slot
    for (const status of ["attended", "no_show", "cancelled"] as const) {
      occupied.status = status;
      const moved = await unwrap(
        api.PATCH("/v1/appointments/{id}", {
          params: { path: { id: other.id } },
          body: { scheduledAt: occupied.scheduledAt, durationMinutes: 40, doctorUserId: HELENA, status: "scheduled" },
        }),
      );
      expect(moved.status).toBe("scheduled");
    }

    // PATCH whose resulting status is not active (cancelled) also does not clash
    occupied.status = "confirmed";
    const cancelled = await unwrap(
      api.PATCH("/v1/appointments/{id}", {
        params: { path: { id: other.id } },
        body: { scheduledAt: occupied.scheduledAt, durationMinutes: 40, doctorUserId: HELENA, status: "cancelled" },
      }),
    );
    expect(cancelled.status).toBe("cancelled");

    // POST: confirmed slot blocks, non-active slot does not
    await expect(
      unwrap(api.POST("/v1/appointments", { body: { contactId: "p-0002", doctorUserId: HELENA, type: "first_visit", scheduledAt: occupied.scheduledAt } })),
    ).rejects.toMatchObject({ status: 409, code: "CONFLICT" });
    occupied.status = "attended";
    const created = await unwrap(api.POST("/v1/appointments", { body: { contactId: "p-0002", doctorUserId: HELENA, type: "first_visit", scheduledAt: occupied.scheduledAt } }));
    expect(created.status).toBe("scheduled");
  });

  it("shows a clear conflict error when the API rejects an overlapping appointment (409)", async () => {
    const user = await openAgenda();
    const form = screen.getByRole("heading", { name: "Consultas" }).closest("section")!;
    const target = clinicalDb.appointments.find((a) => a.id === "ap-today-1")!;
    const before = clinicalDb.appointments.length;

    await user.selectOptions(within(form).getByLabelText("Paciente"), "p-0002");
    await user.type(within(form).getByLabelText("Data e hora"), localDateTime(target.scheduledAt));
    await user.selectOptions(within(form).getByLabelText("Profissional"), HELENA);
    await user.click(within(form).getByRole("button", { name: "Agendar" }));

    const alert = await within(form).findByRole("alert");
    expect(alert).toHaveTextContent("Profissional já tem consulta nesse horário");
    expect(clinicalDb.appointments).toHaveLength(before);
  });
});
