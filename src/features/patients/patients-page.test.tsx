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

  it("validates CPF locally and shows a clear duplicate-CPF error from the API", async () => {
    signIn("agent");
    nav.pathname = "/patients";
    renderWithProviders(<PatientsPage />);
    const user = userEvent.setup();
    await screen.findByText("Maria Souza");
    const before = clinicalDb.patients.length;

    await user.type(screen.getByLabelText("Nome completo"), "Carla CPF");
    await user.type(screen.getByLabelText("Telefone (E.164)"), "+5511977776666");
    await user.type(screen.getByLabelText("CPF (opcional)"), "123.456.789-00");
    await user.click(screen.getByRole("button", { name: "Cadastrar paciente" }));
    expect(screen.getAllByText("CPF inválido. Confira os 11 dígitos.").length).toBeGreaterThan(0);
    expect(clinicalDb.patients).toHaveLength(before);

    // valid CPF already used by Maria → 409 conflict message shown in the form
    await user.clear(screen.getByLabelText("CPF (opcional)"));
    await user.type(screen.getByLabelText("CPF (opcional)"), "529.982.247-25");
    await user.click(screen.getByRole("button", { name: "Cadastrar paciente" }));
    expect(await screen.findByText("Já existe um contato com este CPF")).toBeInTheDocument();
    expect(clinicalDb.patients).toHaveLength(before);
  });

  it("registers the complete patient (CPF, birth date, sex, address, guardian, emergency contact and insurance) and shows it on expansion", async () => {
    signIn("agent");
    nav.pathname = "/patients";
    renderWithProviders(<PatientsPage />);
    const user = userEvent.setup();
    await screen.findByText("Maria Souza");

    await user.type(screen.getByLabelText("Nome completo"), "Carla Registro");
    await user.type(screen.getByLabelText("Telefone (E.164)"), "+5511977776666");
    await user.type(screen.getByLabelText("E-mail (opcional)"), "carla.registro@example.test");
    await user.type(screen.getByLabelText("CPF (opcional)"), "111.444.777-35");
    await user.type(screen.getByLabelText("Data de nascimento (opcional)"), "1990-08-20");
    await user.selectOptions(screen.getByLabelText("Sexo"), "female");
    await user.type(screen.getByLabelText("CEP"), "01001-000");
    await user.type(screen.getByLabelText("Rua"), "Praça da Sé");
    await user.type(screen.getByLabelText("Número"), "100");
    await user.type(screen.getByLabelText("Complemento"), "Sala 2");
    await user.type(screen.getByLabelText("Bairro"), "Sé");
    await user.type(screen.getByLabelText("Cidade"), "São Paulo");
    await user.type(screen.getByLabelText("UF"), "sp");
    await user.type(screen.getByLabelText("Responsável legal"), "Marta Registro");
    await user.type(screen.getByLabelText("Telefone do responsável"), "+5511966665555");
    await user.type(screen.getByLabelText("Contato de emergência"), "Paulo Registro");
    await user.type(screen.getByLabelText("Telefone de emergência"), "+5511966664444");
    await user.type(screen.getByLabelText("Convênio"), "Amil");
    await user.type(screen.getByLabelText("Número da carteirinha"), "998877");
    await user.click(screen.getByRole("button", { name: "Cadastrar paciente" }));

    const row = (await screen.findByText("Carla Registro")).closest("tr")!;
    expect(within(row).getByText("111.444.777-35")).toBeInTheDocument();
    expect(within(row).getByText("20/08/1990")).toBeInTheDocument();
    expect(within(row).getByText("Amil")).toBeInTheDocument();
    const saved = clinicalDb.patients.find((p) => p.name === "Carla Registro")!;
    expect(saved).toMatchObject({
      cpf: "11144477735",
      birthDate: "1990-08-20",
      sex: "female",
      guardianName: "Marta Registro",
      guardianPhone: "+5511966665555",
      emergencyContactName: "Paulo Registro",
      emergencyContactPhone: "+5511966664444",
      insuranceName: "Amil",
      insuranceNumber: "998877",
      address: { cep: "01001-000", street: "Praça da Sé", number: "100", complement: "Sala 2", district: "Sé", city: "São Paulo", state: "SP" },
    });

    // expand the row to see all registration details
    await user.click(within(row).getByRole("button", { name: /Ver dados/ }));
    expect(screen.getByText("Praça da Sé, 100 · Sala 2 · Sé · São Paulo/SP · CEP 01001-000")).toBeInTheDocument();
    expect(screen.getByText("Marta Registro · +5511966665555")).toBeInTheDocument();
    expect(screen.getByText("Paulo Registro · +5511966664444")).toBeInTheDocument();
    expect(screen.getByText("Amil · carteirinha 998877")).toBeInTheDocument();

    // search also matches CPF digits
    await user.type(screen.getByLabelText("Buscar paciente"), "111444777");
    await waitFor(() => expect(screen.queryByText("Maria Souza")).not.toBeInTheDocument());
    expect(screen.getByText("Carla Registro")).toBeInTheDocument();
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
