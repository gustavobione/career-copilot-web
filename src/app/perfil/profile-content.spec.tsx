import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { importProfileAction } from "@/app/perfil/actions";
import { ProfileContent } from "@/app/perfil/profile-content";
import { getProfile, getProfileDraft, type ApiError, type Profile } from "@/lib/api/client";

vi.mock("@/lib/api/client", () => ({ getProfile: vi.fn(), getProfileDraft: vi.fn() }));
vi.mock("@/lib/api/browser", () => ({ getDraft: vi.fn(), startDraft: vi.fn() }));
vi.mock("@/app/perfil/actions", () => ({ importProfileAction: vi.fn(), profileChangedAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

// Only the sizes of the lists matter to the summary.
const profile = {
  identity: { name: "Ana Exemplo" },
  experiences: [{}, {}],
  projects: [{}],
  skills: [{}, {}, {}, {}],
  variants: [{}, {}, {}],
} as Profile;

type ProfileResult = Awaited<ReturnType<typeof getProfile>>;
type DraftResult = Awaited<ReturnType<typeof getProfileDraft>>;

function error(status: number, code: ApiError["code"], message: string) {
  return { ok: false, kind: "error", status, error: { code, message } } as const;
}
const offline = { ok: false, kind: "offline" } as const;
const noProfile = error(404, "NOT_FOUND", "Nenhum perfil cadastrado.");
const noDraft = error(404, "NOT_FOUND", "Nenhum rascunho em andamento.");
const withProfile = { ok: true, data: profile } as ProfileResult;
const withDraft = { ok: true, data: {} } as DraftResult;
const broken = error(500, "INTERNAL", "Erro interno do servidor.");

async function renderContent(profileResult: ProfileResult, draftResult: DraftResult = noDraft) {
  vi.mocked(getProfile).mockResolvedValue(profileResult);
  vi.mocked(getProfileDraft).mockResolvedValue(draftResult);
  return render(await ProfileContent());
}

const actions = () => [...screen.queryAllByRole("link"), ...screen.queryAllByRole("button")];
/** The buttons and button-like links painted as the main one. */
const filled = () =>
  actions()
    .filter((element) => element.classList.contains("bg-primary"))
    .map((element) => element.textContent);
const link = (name: string) => screen.queryByRole("link", { name });
const editButton = () => screen.queryByRole("button", { name: "Editar perfil" });
const yaml = () => screen.getByText("Importar YAML").closest("details")!;
const notice = () => screen.queryByText("Você tem uma revisão em andamento.");
const unreadDraft = () => screen.queryByText(/Não consegui ver se há uma revisão em andamento/);

function expectImportLink() {
  expect(link("Importar CVs em PDF")).toHaveAttribute("href", "/perfil/importar");
}

function expectClosedYaml() {
  expect(yaml()).not.toHaveAttribute("open");
  expect(within(yaml()).getByRole("textbox", { name: "Conteúdo YAML" })).toBeInTheDocument();
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("ProfileContent", () => {
  it.each([
    ["as duas leituras", offline, offline],
    ["a do perfil", offline, withDraft],
  ] as const)("API fora do ar (%s) → só o aviso", async (_, profileResult, draftResult) => {
    await renderContent(profileResult, draftResult);
    expect(screen.getByRole("alert")).toHaveTextContent("A API não está rodando.");
    expect(actions()).toEqual([]);
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });

  it("sem perfil e sem rascunho → importar CVs em destaque, YAML fechado", async () => {
    await renderContent(noProfile);
    expect(screen.getByRole("heading", { name: "Nenhum perfil ainda" })).toBeInTheDocument();
    expectImportLink();
    expect(filled()).toEqual(["Importar CVs em PDF"]);
    expectClosedYaml();
    expect(notice()).not.toBeInTheDocument();
    expect(unreadDraft()).not.toBeInTheDocument();
    expect(editButton()).not.toBeInTheDocument();
    expect(link("Exportar YAML")).not.toBeInTheDocument();
    expect(screen.queryByText("Importar substitui o perfil atual.")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("sem perfil e com rascunho → aviso com Continuar em destaque", async () => {
    await renderContent(noProfile, withDraft);
    expect(notice()).toBeInTheDocument();
    expect(link("Continuar")).toHaveAttribute("href", "/perfil/editar");
    expectImportLink();
    expect(filled()).toEqual(["Continuar"]);
    // The notice comes first.
    expect(actions()[0]).toHaveTextContent("Continuar");
    expect(editButton()).not.toBeInTheDocument();
    expectClosedYaml();
  });

  it("com perfil → editar em destaque, importar, exportar e YAML fechado", async () => {
    await renderContent(withProfile);
    expect(screen.getByRole("heading", { name: "Ana Exemplo" })).toBeInTheDocument();
    const counts = screen
      .getAllByRole("term")
      .map((term) => [term.textContent, term.nextElementSibling?.textContent]);
    expect(counts).toEqual([
      ["Experiências", "2"],
      ["Projetos", "1"],
      ["Skills", "4"],
      ["Versões de CV", "3"],
    ]);
    expect(filled()).toEqual(["Editar perfil"]);
    expectImportLink();
    expect(link("Exportar YAML")).toHaveAttribute("href", "http://127.0.0.1:3001/profile/export");
    expect(notice()).not.toBeInTheDocument();
    expectClosedYaml();
    expect(screen.getByText("Importar substitui o perfil atual.")).toBeInTheDocument();
  });

  it("com perfil e rascunho → só Continuar em destaque, sem Editar perfil", async () => {
    await renderContent(withProfile, withDraft);
    expect(notice()).toBeInTheDocument();
    expect(filled()).toEqual(["Continuar"]);
    expect(actions()[0]).toHaveTextContent("Continuar");
    expect(editButton()).not.toBeInTheDocument();
    expectImportLink();
    expect(link("Exportar YAML")).toBeInTheDocument();
    expectClosedYaml();
  });

  it.each([offline, broken])("o rascunho ilegível (%j) não esconde o perfil", async (draftResult) => {
    await renderContent(withProfile, draftResult);
    expect(screen.getByRole("heading", { name: "Ana Exemplo" })).toBeInTheDocument();
    expect(unreadDraft()).toBeInTheDocument();
    expect(link("Abrir a revisão")).toHaveAttribute("href", "/perfil/editar");
    expect(filled()).toEqual(["Editar perfil"]);
    expect(notice()).not.toBeInTheDocument();
  });

  it("sem perfil e rascunho ilegível → a linha e o importar", async () => {
    await renderContent(noProfile, broken);
    expect(unreadDraft()).toBeInTheDocument();
    expect(filled()).toEqual(["Importar CVs em PDF"]);
  });

  it("o perfil ilegível → mensagem da API, importar CVs e YAML para consertar", async () => {
    await renderContent(broken);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível carregar o perfil. Erro interno do servidor.",
    );
    expectImportLink();
    expect(filled()).toEqual(["Importar CVs em PDF"]);
    expect(editButton()).not.toBeInTheDocument();
    expect(link("Exportar YAML")).not.toBeInTheDocument();
    expectClosedYaml();
    expect(screen.getByText("Importar substitui o perfil atual.")).toBeInTheDocument();
  });

  it("o perfil ilegível com rascunho → Continuar em destaque", async () => {
    await renderContent(broken, withDraft);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(filled()).toEqual(["Continuar"]);
  });

  it("o primeiro import por YAML avisa o sucesso depois que o resumo aparece", async () => {
    vi.mocked(importProfileAction).mockResolvedValue({ status: "ok" });
    const user = userEvent.setup();
    const { rerender } = await renderContent(noProfile);
    const details = yaml();
    await user.click(screen.getByText("Importar YAML"));
    expect(details).toHaveAttribute("open");
    await user.type(screen.getByRole("textbox"), "identity: x");
    await user.click(screen.getByRole("button", { name: "Importar" }));

    vi.mocked(getProfile).mockResolvedValue(withProfile);
    rerender(await ProfileContent());
    expect(screen.getByRole("heading", { name: "Ana Exemplo" })).toBeInTheDocument();
    expect(yaml()).toBe(details);
    expect(details).toHaveAttribute("open");
    expect(screen.getByRole("status")).toHaveTextContent("Perfil importado.");
  });

  it("uma revisão que aparece não refaz o formulário", async () => {
    const { rerender } = await renderContent(withProfile);
    const textarea = screen.getByRole("textbox");
    vi.mocked(getProfileDraft).mockResolvedValue(withDraft);
    rerender(await ProfileContent());
    expect(screen.getByRole("textbox")).toBe(textarea);
    expect(notice()).toBeInTheDocument();
  });
});
