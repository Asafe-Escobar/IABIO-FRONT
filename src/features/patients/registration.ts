import type { paths } from "@/lib/api/schema";

export type CreateContactBody = paths["/v1/contacts"]["post"]["requestBody"]["content"]["application/json"];
export type ContactSex = "female" | "male" | "other" | "not_informed";

export interface PatientAddressForm {
  cep: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  state: string;
}

export interface PatientRegistrationForm {
  name: string;
  phone: string;
  email: string;
  cpf: string;
  birthDate: string;
  sex: "" | ContactSex;
  address: PatientAddressForm;
  guardianName: string;
  guardianPhone: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  insuranceName: string;
  insuranceNumber: string;
}

export const SEX_OPTIONS: { value: "" | ContactSex; label: string }[] = [
  { value: "", label: "Não informado" },
  { value: "female", label: "Feminino" },
  { value: "male", label: "Masculino" },
  { value: "other", label: "Outro" },
  { value: "not_informed", label: "Prefere não informar" },
];

export const SEX_LABELS: Record<ContactSex, string> = {
  female: "Feminino",
  male: "Masculino",
  other: "Outro",
  not_informed: "Prefere não informar",
};

export function emptyPatientForm(): PatientRegistrationForm {
  return {
    name: "",
    phone: "",
    email: "",
    cpf: "",
    birthDate: "",
    sex: "",
    address: { cep: "", street: "", number: "", complement: "", district: "", city: "", state: "" },
    guardianName: "",
    guardianPhone: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    insuranceName: "",
    insuranceNumber: "",
  };
}

export function normalizeCpf(value: string): string {
  return value.replace(/\D/g, "");
}

/** Brazilian CPF validation (11 digits, rejects repeated digits and invalid check digits). */
export function isValidCpf(value: string): boolean {
  const digits = normalizeCpf(value);
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  const checkDigit = (len: number): number => {
    let sum = 0;
    for (let i = 0; i < len; i += 1) sum += Number(digits[i]) * (len + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return checkDigit(9) === Number(digits[9]) && checkDigit(10) === Number(digits[10]);
}

export function formatCpf(value: string | null | undefined): string {
  const digits = normalizeCpf(value ?? "").slice(0, 11);
  if (digits.length !== 11) return value ?? "—";
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

export function formatCep(value: string | null | undefined): string {
  const digits = (value ?? "").replace(/\D/g, "");
  if (digits.length !== 8) return value ?? "";
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

/** Formats an ISO calendar date (YYYY-MM-DD) without timezone shifts. */
export function formatBirthDate(value: string | null | undefined): string {
  if (!value) return "—";
  const parts = value.split("-");
  if (parts.length !== 3) return value;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function isValidBirthDate(value: string, now: Date = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  if (parsed.toISOString().slice(0, 10) !== value) return false;
  return parsed.getTime() <= now.getTime();
}

export type PatientFormErrors = Partial<Record<"name" | "phone" | "email" | "cpf" | "birthDate" | "address", string>>;

export function validatePatientForm(form: PatientRegistrationForm): PatientFormErrors {
  const errors: PatientFormErrors = {};
  if (form.name.trim().length < 2) errors.name = "Informe o nome completo (mínimo 2 caracteres).";
  if (form.phone.replace(/\D/g, "").length < 8) errors.phone = "Informe um telefone válido com DDD (mínimo 8 dígitos).";
  if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = "Informe um e-mail válido.";
  if (form.cpf.trim() && !isValidCpf(form.cpf)) errors.cpf = "CPF inválido. Confira os 11 dígitos.";
  if (form.birthDate.trim() && !isValidBirthDate(form.birthDate.trim())) errors.birthDate = "Data de nascimento inválida (não pode ser futura).";
  const { cep, state } = form.address;
  if (cep.trim() && cep.replace(/\D/g, "").length !== 8) errors.address = "CEP inválido. Informe os 8 dígitos.";
  else if (state.trim() && state.trim().length !== 2) errors.address = "UF deve ter 2 letras (ex.: SP).";
  return errors;
}

const cleaned = (value: string): string | undefined => {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

/** Builds the POST /v1/contacts body, sending only the filled optional fields. */
export function buildContactPayload(form: PatientRegistrationForm): CreateContactBody {
  const addressEntries = Object.entries({
    cep: cleaned(form.address.cep),
    street: cleaned(form.address.street),
    number: cleaned(form.address.number),
    complement: cleaned(form.address.complement),
    district: cleaned(form.address.district),
    city: cleaned(form.address.city),
    state: cleaned(form.address.state)?.toUpperCase(),
  }).filter(([, value]) => value !== undefined);
  const address = addressEntries.length ? Object.fromEntries(addressEntries) : undefined;
  return {
    name: form.name.trim(),
    phone: form.phone.trim(),
    ...(cleaned(form.email) ? { email: cleaned(form.email) } : {}),
    ...(cleaned(form.cpf) ? { cpf: normalizeCpf(form.cpf) } : {}),
    ...(cleaned(form.birthDate) ? { birthDate: form.birthDate.trim() } : {}),
    ...(form.sex ? { sex: form.sex } : {}),
    ...(address ? { address } : {}),
    ...(cleaned(form.guardianName) ? { guardianName: cleaned(form.guardianName) } : {}),
    ...(cleaned(form.guardianPhone) ? { guardianPhone: cleaned(form.guardianPhone) } : {}),
    ...(cleaned(form.emergencyContactName) ? { emergencyContactName: cleaned(form.emergencyContactName) } : {}),
    ...(cleaned(form.emergencyContactPhone) ? { emergencyContactPhone: cleaned(form.emergencyContactPhone) } : {}),
    ...(cleaned(form.insuranceName) ? { insuranceName: cleaned(form.insuranceName) } : {}),
    ...(cleaned(form.insuranceNumber) ? { insuranceNumber: cleaned(form.insuranceNumber) } : {}),
  };
}
