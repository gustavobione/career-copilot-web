import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CvsContent } from "@/app/cvs/cvs-content";
import { listVariants } from "@/lib/api/client";

vi.mock("@/lib/api/client", () => ({ listVariants: vi.fn() }));

async function renderContent(result: Awaited<ReturnType<typeof listVariants>>) {
  vi.mocked(listVariants).mockResolvedValue(result);
  return render(await CvsContent());
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("CvsContent", () => {
  it("API fora do ar → só o aviso", async () => {
    await renderContent({ ok: false, kind: "offline" });
    expect(screen.getByRole("alert")).toHaveTextContent("A API não está rodando.");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("outro erro → mensagem da API", async () => {
    await renderContent({
      ok: false,
      kind: "error",
      status: 500,
      error: { code: "INTERNAL", message: "Erro interno do servidor." },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível carregar os CVs. Erro interno do servidor.",
    );
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("lista vazia mostra a mensagem e o link para /perfil", async () => {
    await renderContent({ ok: true, data: [] });
    expect(
      screen.getByText("Nenhuma versão de CV ainda. Crie uma ao editar o perfil ou importe um CV em PDF."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir para o Perfil" })).toHaveAttribute(
      "href",
      "/perfil",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("com variantes → a lista com os links da API", async () => {
    await renderContent({ ok: true, data: [{ id: "qa-pt", name: "QA", lang: "pt-BR" }] });
    expect(screen.getByRole("link", { name: /^Abrir PDF/ })).toHaveAttribute(
      "href",
      "http://127.0.0.1:3001/resumes/variants/qa-pt/pdf",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
