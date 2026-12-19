import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getSessionSnapshot } from "@/lib/auth/session-store";
import { renderWithProviders, signIn } from "@/test/utils";

import { AppShell } from "./app-shell";
import { PageGuard } from "./page-guard";

const router = { replace: vi.fn(), push: vi.fn(), refresh: vi.fn(), back: vi.fn(), forward: vi.fn(), prefetch: vi.fn() };
let pathname = "/inbox";
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => pathname }));

beforeEach(() => {
  pathname = "/inbox";
  Object.values(router).forEach((fn) => fn.mockReset());
});

function renderShell() {
  return renderWithProviders(
    <AppShell>
      <PageGuard>
        <p>conteúdo da página</p>
      </PageGuard>
    </AppShell>,
  );
}

describe("AppShell + PageGuard", () => {
  it("sends signed-out users to the login page", async () => {
    renderShell();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByText("conteúdo da página")).not.toBeInTheDocument();
  });

  it("shows the navigation for the user's role", () => {
    signIn("agent");
    renderShell();
    const nav = screen.getAllByRole("navigation", { name: "Navegação principal" })[0]!;
    expect(within(nav).getByRole("link", { name: "Inbox" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).queryByRole("link", { name: "Usuários" })).not.toBeInTheDocument();
    expect(screen.getByText("conteúdo da página")).toBeInTheDocument();
  });

  it("shows admin pages to admins", () => {
    signIn("admin");
    renderShell();
    const nav = screen.getAllByRole("navigation", { name: "Navegação principal" })[0]!;
    expect(within(nav).getByRole("link", { name: "Usuários" })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Configuração do agente" })).toBeInTheDocument();
  });

  it("blocks pages the role cannot access", () => {
    pathname = "/users";
    signIn("agent");
    renderShell();
    expect(screen.getByText("Acesso restrito")).toBeInTheDocument();
    expect(screen.queryByText("conteúdo da página")).not.toBeInTheDocument();
  });

  it("signs out from the user menu", async () => {
    signIn("manager");
    renderShell();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Menu do usuário/ }));
    await user.click(await screen.findByRole("menuitem", { name: "Sair" }));
    expect(getSessionSnapshot()).toBeNull();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
  });
});
