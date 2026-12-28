import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme-provider";
import { ThemeToggle } from "@/components/theme-toggle";

function mockSystemTheme(theme: "light" | "dark") {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("dark") && theme === "dark",
    media: query,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

function renderToggle() {
  return render(
    <ThemeProvider>
      <ThemeToggle />
    </ThemeProvider>,
  );
}

async function choose(option: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Mudar tema" }));
  await user.click(await screen.findByRole("menuitemradio", { name: option }));
}

const html = document.documentElement;

beforeEach(() => mockSystemTheme("light"));

afterEach(() => {
  cleanup();
  localStorage.clear();
  html.className = "";
  vi.unstubAllGlobals();
});

describe("ThemeToggle", () => {
  it("segue o tema do sistema por padrão", async () => {
    mockSystemTheme("dark");
    renderToggle();
    await waitFor(() => expect(html).toHaveClass("dark"));
  });

  it("muda para escuro e guarda a escolha", async () => {
    renderToggle();
    expect(html).not.toHaveClass("dark");
    await choose("Escuro");
    await waitFor(() => expect(html).toHaveClass("dark"));
    expect(localStorage.getItem("theme")).toBe("dark");
  });

  it("claro vence o sistema escuro", async () => {
    mockSystemTheme("dark");
    renderToggle();
    await choose("Claro");
    await waitFor(() => expect(html).not.toHaveClass("dark"));
    expect(localStorage.getItem("theme")).toBe("light");
  });

  it("marca no menu a opção em uso", async () => {
    localStorage.setItem("theme", "dark");
    renderToggle();
    await userEvent.click(screen.getByRole("button", { name: "Mudar tema" }));
    expect(await screen.findByRole("menuitemradio", { name: "Escuro" })).toBeChecked();
    expect(screen.getByRole("menuitemradio", { name: "Sistema" })).not.toBeChecked();
  });
});
