import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { navGroups } from "@/lib/nav";

const usePathname = vi.hoisted(() => vi.fn<() => string>());

vi.mock("next/navigation", () => ({ usePathname }));

function renderSidebar(pathname: string) {
  usePathname.mockReturnValue(pathname);
  render(
    <SidebarProvider>
      <AppSidebar />
    </SidebarProvider>,
  );
}

function link(name: string) {
  return screen.getByRole("link", { name });
}

function currentLinks() {
  return screen.getAllByRole("link").filter((element) => element.hasAttribute("aria-current"));
}

// O jsdom não tem matchMedia; a barra lateral o usa para saber se está no celular.
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AppSidebar", () => {
  it("tem um link para cada tela", () => {
    renderSidebar("/");
    const items = navGroups.flatMap((group) => group.items);
    expect(screen.getAllByRole("link")).toHaveLength(items.length);
    for (const item of items) {
      expect(link(item.label)).toHaveAttribute("href", item.href);
    }
    expect(link("Perfil")).toHaveAttribute("href", "/perfil");
    expect(link("CVs")).toHaveAttribute("href", "/cvs");
  });

  it.each([
    ["/", "Hoje"],
    ["/perfil", "Perfil"],
    ["/perfil/x", "Perfil"],
    ["/cvs", "CVs"],
  ])("em %s marca só %s como tela atual", (pathname, label) => {
    renderSidebar(pathname);
    expect(currentLinks()).toEqual([link(label)]);
    expect(link(label)).toHaveAttribute("aria-current", "page");
  });

  it.each(["/perfil-antigo", "/cvs2"])("em %s não marca nenhuma tela", (pathname) => {
    renderSidebar(pathname);
    expect(currentLinks()).toEqual([]);
  });
});
