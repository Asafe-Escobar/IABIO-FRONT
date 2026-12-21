import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getSessionSnapshot } from "@/lib/auth/session-store";
import { setLogoutReason } from "@/lib/auth/session-storage";
import { server } from "@/mocks/node";
import { renderWithProviders, signIn } from "@/test/utils";

import { LoginScreen } from "./login-screen";

const router = { replace: vi.fn(), push: vi.fn(), refresh: vi.fn(), back: vi.fn(), forward: vi.fn(), prefetch: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/login" }));

beforeEach(() => {
  Object.values(router).forEach((fn) => fn.mockReset());
});

async function fillAndSubmit(email: string, password: string) {
  const user = userEvent.setup();
  if (email) await user.type(await screen.findByLabelText("E-mail"), email);
  if (password) await user.type(screen.getByLabelText("Senha"), password);
  await user.click(screen.getByRole("button", { name: "Entrar" }));
}

describe("login flow", () => {
  it("signs in, stores the session and goes to the day panel", async () => {
    renderWithProviders(<LoginScreen />);
    await fillAndSubmit("Admin@IABIO.dev", "iabio123");

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/dashboard"));
    const session = getSessionSnapshot();
    expect(session?.user.email).toBe("admin@iabio.dev");
    expect(session?.user.role).toBe("admin");
    expect(session?.token.split(".")).toHaveLength(3);
  });

  it("validates the fields before calling the API", async () => {
    const onLogin = vi.fn();
    server.use(
      http.post("http://api.test/v1/auth/login", () => {
        onLogin();
        return HttpResponse.json({});
      }),
    );
    renderWithProviders(<LoginScreen />);
    await fillAndSubmit("", "");

    expect(await screen.findByText("Informe o e-mail.")).toBeInTheDocument();
    expect(screen.getByText("Informe a senha.")).toBeInTheDocument();
    expect(screen.getByLabelText("E-mail")).toHaveAttribute("aria-invalid", "true");
    expect(onLogin).not.toHaveBeenCalled();
  });

  it("rejects an invalid e-mail", async () => {
    renderWithProviders(<LoginScreen />);
    await fillAndSubmit("nao-e-email", "x");
    expect(await screen.findByText("Informe um e-mail válido.")).toBeInTheDocument();
  });

  it("shows a message for wrong credentials and stays signed out", async () => {
    renderWithProviders(<LoginScreen />);
    await fillAndSubmit("admin@iabio.dev", "errada");

    expect(await screen.findByRole("alert")).toHaveTextContent("E-mail ou senha incorretos.");
    expect(getSessionSnapshot()).toBeNull();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("explains the rate limit (429)", async () => {
    server.use(
      http.post("http://api.test/v1/auth/login", () =>
        HttpResponse.json({ error: { code: "RATE_LIMITED", message: "Too many", requestId: "r1" } }, { status: 429 }),
      ),
    );
    renderWithProviders(<LoginScreen />);
    await fillAndSubmit("admin@iabio.dev", "iabio123");
    expect(await screen.findByRole("alert")).toHaveTextContent(/Muitas tentativas de login/);
  });

  it("explains when the API cannot be reached", async () => {
    server.use(http.post("http://api.test/v1/auth/login", () => HttpResponse.error()));
    renderWithProviders(<LoginScreen />);
    await fillAndSubmit("admin@iabio.dev", "iabio123");
    expect(await screen.findByRole("alert")).toHaveTextContent(/Não foi possível conectar à API/);
  });

  it("tells the user the session expired, once", async () => {
    setLogoutReason("expired");
    const { unmount } = renderWithProviders(<LoginScreen />);
    expect(await screen.findByText(/Sua sessão expirou/)).toBeInTheDocument();
    unmount();

    renderWithProviders(<LoginScreen />);
    await screen.findByLabelText("E-mail");
    expect(screen.queryByText(/Sua sessão expirou/)).not.toBeInTheDocument();
  });

  it("redirects an already signed-in user to the day panel", async () => {
    signIn("agent");
    renderWithProviders(<LoginScreen />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/dashboard"));
  });
});
