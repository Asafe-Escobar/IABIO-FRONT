import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { PatientsPage } from "@/features/patients/patients-page";
import { clinicalDb } from "@/mocks/clinical";
import { renderWithProviders, signIn } from "@/test/utils";

const nav = vi.hoisted(() => ({ pathname: "/patients" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => nav.pathname,
  useParams: () => ({}),
}));

describe("patients register (/patients)", () => {
  it("lists contacts, registers a real patient and searches by name or phone", async () => {
    signIn("agent");
    nav.pathname = "/patients";
    renderWithProviders(<PatientsPage />);
    const user = userEvent.setup();

    expect(await screen.findByRole("heading", { name: "Pacientes" })).toBeInTheDocument();
    expect(await screen.findByText("Maria Souza")).toBeInTheDocument();
    const createButton = screen.getByRole("button", { name: "Cadastrar paciente" });
    expect(createButton).toBeDisabled();

    await user.type(screen.getByLabelText("Nome completo"), "Pedro Teste");
    await user.type(screen.getByLabelText("Telefone (E.164)"), "+5511988887777");
    await user.type(screen.getByLabelText("E-mail (opcional)"), "pedro@teste.com");
    await user.click(createButton);

    const row = (await screen.findByText("Pedro Teste")).closest("tr")!;
    expect(within(row).getByText("+5511988887777")).toBeInTheDocument();
    expect(within(row).getByText("pedro@teste.com")).toBeInTheDocument();
    expect(clinicalDb.patients.some((p) => p.name === "Pedro Teste" && p.phoneE164 === "+5511988887777")).toBe(true);

    // search narrows the list by name
    await user.type(screen.getByLabelText("Buscar paciente"), "Pedro");
    await waitFor(() => expect(screen.queryByText("Maria Souza")).not.toBeInTheDocument());
    expect(screen.getByText("Pedro Teste")).toBeInTheDocument();

    // and by phone
    await user.clear(screen.getByLabelText("Buscar paciente"));
    await user.type(screen.getByLabelText("Buscar paciente"), "+551199999000");
    expect(await screen.findByText("Maria Souza")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Pedro Teste")).not.toBeInTheDocument());

    // no match
    await user.clear(screen.getByLabelText("Buscar paciente"));
    await user.type(screen.getByLabelText("Buscar paciente"), "inexistente");
    expect(await screen.findByText("Nenhum paciente encontrado")).toBeInTheDocument();

    // duplicate phone is rejected as a conflict (409) and keeps a single record
    await user.clear(screen.getByLabelText("Buscar paciente"));
    await user.type(screen.getByLabelText("Nome completo"), "Pedro Duplicado");
    await user.type(screen.getByLabelText("Telefone (E.164)"), "+5511988887777");
    await user.click(screen.getByRole("button", { name: "Cadastrar paciente" }));
    await waitFor(() => expect(clinicalDb.patients.filter((p) => p.phoneE164 === "+5511988887777")).toHaveLength(1));
    expect(await screen.findByText("Pedro Teste")).toBeInTheDocument();
  });

  it("lets doctors access the patients register as well", async () => {
    signIn("doctor");
    nav.pathname = "/patients";
    renderWithProviders(<PatientsPage />);
    expect(await screen.findByRole("heading", { name: "Pacientes" })).toBeInTheDocument();
    expect(await screen.findByText("Maria Souza")).toBeInTheDocument();
  });

  it("blocks the patient portal profile", async () => {
    signIn("patient");
    nav.pathname = "/patients";
    renderWithProviders(<PatientsPage />);
    expect(await screen.findByText("Acesso restrito")).toBeInTheDocument();
  });
});
