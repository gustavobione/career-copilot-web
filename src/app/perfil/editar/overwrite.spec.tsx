import { cleanup, act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  button,
  changedElsewhere,
  failure,
  name,
  publish,
  publishButton,
  readProfile,
  save,
  serve,
  server,
  setup,
  write,
} from "@/app/perfil/editar/editor-server";
import { sampleDraft, view } from "@/components/profile-editor/test-data";
import type { Profile } from "@/lib/api/browser";

vi.mock("@/lib/api/browser", () => ({
  getDraft: vi.fn(),
  getProfile: vi.fn(),
  saveDraft: vi.fn(),
  startDraft: vi.fn(),
  discardDraft: vi.fn(),
  publishDraft: vi.fn(),
}));
vi.mock("@/app/perfil/actions", () => ({ profileChangedAction: vi.fn() }));
const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const saved = { ok: true, data: {} as Profile } as const;
const question = () => screen.queryByRole("alertdialog");
const dialog = () => within(screen.getByRole("alertdialog"));
const download = () => screen.queryByRole("link", { name: "Baixar o perfil atual (YAML)" });

beforeEach(() => {
  serve();
  readProfile.mockResolvedValue(saved);
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("salvar por cima do perfil", () => {
  it("pergunta antes, oferecendo baixar o atual", async () => {
    const { user } = await setup();
    await user.click(publishButton());
    expect(screen.getByRole("alertdialog")).toHaveAccessibleName("Salvar por cima do perfil atual?");
    expect(screen.getByRole("alertdialog")).toHaveAccessibleDescription(
      "O perfil inteiro é trocado pelo desta revisão.",
    );
    expect(download()).toHaveAttribute("href", "http://127.0.0.1:3001/profile/export");
    expect(dialog().getByRole("button", { name: "Salvar perfil" })).toBeInTheDocument();
    expect(dialog().getByRole("button", { name: "Cancelar" })).toBeInTheDocument();
    expect(publish).not.toHaveBeenCalled();
  });

  it("confirmar publica e vai para o perfil", async () => {
    const { user } = await setup();
    await user.click(publishButton());
    await user.click(dialog().getByRole("button", { name: "Salvar perfil" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/perfil"));
    expect(publish).toHaveBeenCalledExactlyOnceWith("v1");
    expect(question()).not.toBeInTheDocument();
  });

  it("baixar não fecha a pergunta", async () => {
    const { user } = await setup();
    await user.click(publishButton());
    // jsdom cannot follow the link: only the click matters here.
    download()!.addEventListener("click", (event) => event.preventDefault());
    await user.click(download()!);
    expect(question()).toBeInTheDocument();
    expect(publish).not.toHaveBeenCalled();
  });

  it.each(["botão", "Esc"])("cancelar (%s) não publica e devolve o foco ao botão", async (how) => {
    const { user } = await setup();
    await user.click(publishButton());
    if (how === "Esc") await user.keyboard("{Escape}");
    else await user.click(dialog().getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(question()).not.toBeInTheDocument());
    await waitFor(() => expect(publishButton()).toHaveFocus());
    expect(publish).not.toHaveBeenCalled();
    expect(name()).toBeEnabled();
  });

  it("pergunta só depois de salvar o que foi digitado", async () => {
    let answer!: () => void;
    save.mockImplementationOnce(
      (version, draft) => new Promise((resolve) => (answer = () => resolve(write(version, draft)))),
    );
    const { user } = await setup();
    await user.type(name(), "!");
    await user.click(publishButton());
    expect(readProfile).not.toHaveBeenCalled();
    expect(question()).not.toBeInTheDocument();
    await act(async () => answer());
    expect(question()).toBeInTheDocument();
  });

  it("com campos faltando vai ao primeiro, sem perguntar", async () => {
    server.draft = view(sampleDraft(), [{ path: "identity.location", message: "Preencha este campo." }]);
    const { user } = await setup();
    await user.click(publishButton());
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Onde moro" })).toHaveFocus());
    expect(question()).not.toBeInTheDocument();
    expect(readProfile).not.toHaveBeenCalled();
  });

  it("lê se há perfil na hora do clique: a página dizia que não, e há", async () => {
    const { user } = await setup({ hasProfile: false });
    expect(readProfile).not.toHaveBeenCalled();
    await user.click(publishButton());
    expect(question()).toBeInTheDocument();
  });

  it("sem perfil não há pergunta", async () => {
    readProfile.mockResolvedValue(failure("NOT_FOUND", "Nenhum perfil cadastrado.", 404));
    const { user } = await setup({ hasProfile: true });
    await user.click(publishButton());
    await waitFor(() => expect(push).toHaveBeenCalledWith("/perfil"));
    expect(question()).not.toBeInTheDocument();
  });

  it.each([
    ["erro da API", () => readProfile.mockResolvedValue(failure("INTERNAL", "Perfil fora do formato."))],
    ["API fora do ar", () => readProfile.mockResolvedValue({ ok: false, kind: "offline" })],
    ["resposta estranha", () => readProfile.mockRejectedValue(new Error("x"))],
  ])("sem conseguir ler o perfil (%s) pergunta, sem o link de baixar", async (_, arrange) => {
    arrange();
    const { user } = await setup();
    await user.click(publishButton());
    expect(question()).toHaveTextContent("Não consegui ler o perfil atual, então não dá para baixá-lo.");
    expect(download()).not.toBeInTheDocument();
    expect(publish).not.toHaveBeenCalled();
    await user.click(dialog().getByRole("button", { name: "Salvar perfil" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
  });

  it("esconder a tela fecha a pergunta", async () => {
    const { user, leave, back } = await setup();
    await user.click(publishButton());
    await leave();
    await back();
    expect(question()).not.toBeInTheDocument();
    expect(publish).not.toHaveBeenCalled();
  });

  it("a resposta que chega com a tela escondida não abre a pergunta", async () => {
    let answer!: () => void;
    readProfile.mockImplementation(() => new Promise((resolve) => (answer = () => resolve(saved))));
    const { user, leave, back } = await setup();
    await user.click(publishButton());
    await leave();
    await act(async () => answer());
    await back();
    expect(question()).not.toBeInTheDocument();
    expect(name()).toBeEnabled();
  });

  it("um erro depois de confirmar aparece como antes", async () => {
    publish.mockResolvedValueOnce(failure("INTERNAL", "Não deu para salvar."));
    const { user } = await setup();
    await user.click(publishButton());
    await user.click(dialog().getByRole("button", { name: "Salvar perfil" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não deu para salvar.");
    expect(button("Salvar perfil")).not.toHaveAttribute("aria-disabled", "true");
  });

  it("o rascunho que mudou em outro lugar não é publicado", async () => {
    publish.mockResolvedValueOnce(changedElsewhere);
    const { user } = await setup();
    await user.click(publishButton());
    await user.click(dialog().getByRole("button", { name: "Salvar perfil" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("O rascunho mudou. Confira antes de salvar.");
    expect(push).not.toHaveBeenCalled();
  });
});
