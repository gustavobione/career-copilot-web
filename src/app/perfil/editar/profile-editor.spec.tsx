import { cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  button,
  changed,
  failure,
  name,
  read,
  save,
  saveState,
  saved,
  serve,
  server,
  setup,
  start,
} from "@/app/perfil/editar/editor-server";
import { sampleDraft, view } from "@/components/profile-editor/test-data";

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

beforeEach(serve);

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("sem rascunho", () => {
  beforeEach(() => {
    server.draft = null;
  });

  it("oferece editar o perfil atual e importar", async () => {
    const { user } = await setup();
    expect(screen.getByRole("link", { name: "Importar CVs" })).toHaveAttribute("href", "/perfil/importar");
    await user.click(button("Editar o perfil atual"));
    expect(start).toHaveBeenCalledExactlyOnceWith("PROFILE");
    expect(name()).toHaveValue("Ana Exemplo");
    expect(name()).toHaveFocus();
    // The Perfil screen, kept alive, has to show that there is a review now.
    expect(changed).toHaveBeenCalledOnce();
  });

  it("sem perfil, só importar", async () => {
    await setup({ hasProfile: false });
    expect(screen.queryByRole("button", { name: "Editar o perfil atual" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Importar CVs" })).toBeInTheDocument();
    expect(start).not.toHaveBeenCalled();
  });

  it("mostra por que não começou", async () => {
    start.mockResolvedValueOnce(failure("NOT_FOUND", "Nenhum perfil cadastrado.", 404));
    const { user } = await setup();
    await user.click(button("Editar o perfil atual"));
    expect(screen.getByRole("alert")).toHaveTextContent("Nenhum perfil cadastrado.");
  });
});

describe("rascunho ilegível ou API fora do ar", () => {
  it("mostra o motivo e deixa descartar", async () => {
    const broken = failure("INTERNAL", "O rascunho salvo não segue o formato atual.");
    read.mockResolvedValue(broken);
    server.draft = null;
    const { user } = await setup({ failure: broken });
    expect(screen.getByRole("alert")).toHaveTextContent("não segue o formato atual");
    await user.click(button("Descartar rascunho"));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Descartar" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/perfil"));
  });

  it("offline avisa; quando a API volta, o rascunho aparece", async () => {
    read.mockResolvedValueOnce({ ok: false, kind: "offline" });
    const draft = server.draft;
    const { leave, back } = await setup({ view: null, failure: { ok: false, kind: "offline" } });
    expect(screen.getByRole("alert")).toHaveTextContent(/API/);
    server.draft = draft;
    await leave();
    await back();
    expect(name()).toHaveValue("Ana Exemplo");
  });
});

describe("edição", () => {
  it("um rascunho recém-carregado já está salvo", async () => {
    await setup();
    expect(saveState()).toHaveTextContent("Rascunho salvo");
  });

  it("salva sozinho e, ao recarregar a página, o rascunho volta", async () => {
    const { user, unmount } = await setup();
    await user.type(name(), " Souza");
    expect(saveState()).toHaveTextContent("Salvando…");
    await saved();
    expect(save).toHaveBeenCalledOnce();
    unmount();
    await setup();
    expect(name()).toHaveValue("Ana Exemplo Souza");
  });

  it('falha mostra "Não consegui salvar" e "Tentar de novo" salva', async () => {
    save.mockResolvedValueOnce({ ok: false, kind: "offline" });
    const { user } = await setup();
    await user.type(name(), "!");
    await waitFor(() => expect(saveState()).toHaveTextContent("Não consegui salvar"), { timeout: 3000 });
    await user.click(button("Tentar de novo"));
    // The button goes away: the focus stays on what it was about.
    expect(saveState()).toHaveFocus();
    await saved();
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("404 ao salvar: avisa, bloqueia os campos e oferece voltar ao perfil", async () => {
    const { user } = await setup();
    server.draft = null;
    await user.type(name(), "!");
    expect(
      await screen.findByText("Este rascunho não existe mais: ele foi salvo ou descartado.", {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(name()).toBeDisabled();
    expect(screen.getByRole("link", { name: "Ir para o perfil" })).toHaveAttribute("href", "/perfil");
    expect(screen.queryByRole("button", { name: "Salvar perfil" })).not.toBeInTheDocument();
    expect(start).not.toHaveBeenCalled();
  });

  it("sair da tela salva na hora", async () => {
    const { user, leave } = await setup();
    await user.type(name(), "!");
    await leave();
    expect(save).toHaveBeenCalledOnce();
  });

  it("voltar mostra o rascunho que o servidor tem agora", async () => {
    const { user, leave, back } = await setup();
    await user.type(name(), "!");
    await leave();
    const imported = sampleDraft();
    imported.profile.identity.name = "Bia Exemplo";
    server.draft = view(imported);
    await back();
    expect(name()).toHaveValue("Bia Exemplo");
    await new Promise((done) => setTimeout(done, 900));
    expect(save).toHaveBeenCalledOnce();
  });

  it("voltar mantém o que acabou de ser digitado e salvo", async () => {
    const { user, leave, back } = await setup();
    await user.type(name(), "!");
    await leave();
    await back();
    expect(name()).toHaveValue("Ana Exemplo!");
  });

  it("voltar mantém o que não deu para salvar, e salva", async () => {
    save.mockResolvedValueOnce({ ok: false, kind: "offline" });
    const { user, leave, back } = await setup();
    await user.type(name(), "!");
    await leave();
    await back();
    expect(name()).toHaveValue("Ana Exemplo!");
    await saved();
    expect(server.draft!.draft.profile.identity.name).toBe("Ana Exemplo!");
  });

  it("voltar depois que o rascunho se foi mostra o começo, sem salvar", async () => {
    const { leave, back } = await setup();
    await leave();
    server.draft = null;
    await back();
    expect(screen.getByRole("link", { name: "Importar CVs" })).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });
});

