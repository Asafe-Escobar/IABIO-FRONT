import type { Metadata } from "next";

import { ChangePasswordScreen } from "@/features/auth/change-password";

export const metadata: Metadata = { title: "Trocar senha" };

export default function Page() {
  return <ChangePasswordScreen />;
}
