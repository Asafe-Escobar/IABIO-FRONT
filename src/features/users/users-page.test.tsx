import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { renderWithProviders, signIn } from "@/test/utils";

import { UsersPage } from "./users-page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/users",
  useParams: () => ({}),
}));

describe("users (admin master)", () => {
  it("lists the clinical team (doctor, nutritionist, nurse), invites a nutritionist and deactivates a user", async () => {
    signIn("admin");
    renderWithProviders(<UsersPage />);
    const user = userEvent.setup();
    expect(await screen.findByRole("heading", { name: "Usuários" })).toBeInTheDocument();

    const rowOf = async (name: string) => (await screen.findByText(name)).closest("tr")!;
    expect(await rowOf("Dra. Helena Médica")).toHaveTextContent("Médico(a)");
    expect(await rowOf("Dr. Rafael Nutricionista")).toHaveTextContent("Nutricionista");
    expect(await rowOf("Enf. Carla Enfermeira")).toHaveTextContent("Enfermeiro(a)");

    await user.type(screen.getByLabelText("Nome"), "Dra. Bia");
    await user.type(screen.getByLabelText("E-mail"), "bia@clinica.test");
    await user.selectOptions(screen.getByLabelText("Perfil"), "doctor:nutritionist");
    await user.click(screen.getByRole("button", { name: "Convidar" }));
    const created = await screen.findByRole("status");
    expect(created).toHaveTextContent("bia@clinica.test");
    expect(created).toHaveTextContent("Temp#2026abc");
    await waitFor(async () => expect(await rowOf("Dra. Bia")).toHaveTextContent("Nutricionista"));

    const agentRow = await rowOf("Bruna Atendente");
    await user.click(within(agentRow).getByRole("button", { name: "Desativar" }));
    await waitFor(async () => expect(await rowOf("Bruna Atendente")).toHaveTextContent("Inativo"));
  });

  it("links a patient portal login to an existing contact", async () => {
    signIn("admin");
    renderWithProviders(<UsersPage />);
    const user = userEvent.setup();
    await screen.findByText("Dr. Rafael Nutricionista");
    await user.type(screen.getByLabelText("Nome"), "Paciente Dois");
    await user.type(screen.getByLabelText("E-mail"), "paciente2@clinica.test");
    await user.selectOptions(screen.getByLabelText("Perfil"), "patient");
    expect(screen.getByRole("button", { name: "Convidar" })).toBeDisabled();
    await user.selectOptions(await screen.findByLabelText("Paciente vinculado"), "p-0002");
    expect(screen.getByRole("button", { name: "Convidar" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Convidar" }));
    expect(await screen.findByRole("status")).toHaveTextContent("paciente2@clinica.test");
    expect((await screen.findByText("Paciente Dois")).closest("tr")).toHaveTextContent("Paciente");
  });

  it("is restricted to the admin master", async () => {
    signIn("doctor");
    renderWithProviders(<UsersPage />);
    expect(await screen.findByText("Acesso restrito")).toBeInTheDocument();
  });
});
