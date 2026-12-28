import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProfileContent } from "@/app/perfil/profile-content";
import { getProfile, type ApiError, type Profile } from "@/lib/api/client";

vi.mock("@/lib/api/client", () => ({ getProfile: vi.fn(), importProfile: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

// Only the sizes of the lists matter to the summary.
const profile = {
  identity: { name: "Ana Exemplo" },
  experiences: [{}, {}],
  projects: [{}],
  skills: [{}, {}, {}, {}],
  variants: [{}, {}, {}],
} as Profile;

const warning = "Importar substitui o perfil atual.";

function error(status: number, code: ApiError["code"], message: string) {
  return { ok: false, kind: "error", status, error: { code, message } } as const;
}

async function renderContent(result: Awaited<ReturnType<typeof getProfile>>) {
  vi.mocked(getProfile).mockResolvedValue(result);
  return render(await ProfileContent());
}

function importButton() {
  return screen.queryByRole("button", { name: "Importar" });
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("ProfileContent", () => {
  it("API fora do ar → só o aviso", async () => {
    await renderContent({ ok: false, kind: "offline" });
    expect(screen.getByRole("alert")).toHaveTextContent("A API não está rodando.");
    expect(importButton()).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });

  it("sem perfil → estado vazio com o import, sem aviso de substituição", async () => {
    await renderContent(error(404, "NOT_FOUND", "Nenhum perfil cadastrado."));
    expect(screen.getByRole("heading", { name: "Nenhum perfil ainda" })).toBeInTheDocument();
    expect(importButton()).toBeInTheDocument();
    expect(screen.queryByText(warning)).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("outro erro → mensagem da API e o import para consertar", async () => {
    await renderContent(error(500, "INTERNAL", "Erro interno do servidor."));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível carregar o perfil. Erro interno do servidor.",
    );
    expect(importButton()).toBeInTheDocument();
    expect(screen.getByText(warning)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("com perfil → resumo, exportação e import", async () => {
    await renderContent({ ok: true, data: profile });
    expect(screen.getByRole("heading", { name: "Ana Exemplo" })).toBeInTheDocument();
    const counts = screen
      .getAllByRole("term")
      .map((term) => [term.textContent, term.nextElementSibling?.textContent]);
    expect(counts).toEqual([
      ["Experiências", "2"],
      ["Projetos", "1"],
      ["Skills", "4"],
      ["Variantes", "3"],
    ]);
    expect(screen.getByRole("link", { name: "Exportar YAML" })).toHaveAttribute(
      "href",
      "http://127.0.0.1:3001/profile/export",
    );
    expect(importButton()).toBeInTheDocument();
    expect(screen.getByText(warning)).toBeInTheDocument();
  });

  it("o formulário continua o mesmo quando o primeiro import cria o perfil", async () => {
    const { rerender } = await renderContent(error(404, "NOT_FOUND", "Nenhum perfil cadastrado."));
    const textarea = screen.getByRole("textbox");

    vi.mocked(getProfile).mockResolvedValue({ ok: true, data: profile });
    rerender(await ProfileContent());
    expect(screen.getByRole("textbox")).toBe(textarea);
  });
});
