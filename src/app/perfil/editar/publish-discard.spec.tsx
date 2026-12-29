import { cleanup, act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  button,
  changed,
  discard,
  failure,
  name,
  publish,
  publishButton,
  read,
  save,
  saveState,
  saved,
  serve,
  server,
  setup,
  write,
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

describe("pendências", () => {
  const issues = [
    { path: "experiences.0.company", message: "Preencha este campo." },
    { path: "education.0.kind", message: "Preencha este campo." },
    { path: "identity.location", message: "Preencha este campo." },
  ];
  const location = () => screen.getByRole("textbox", { name: "Onde moro" });

  beforeEach(() => {
    server.draft = view(sampleDraft(), issues);
  });

  it('"Faltam N campos" leva ao primeiro da tela', async () => {
    const { user } = await setup();
    await user.click(button("Faltam 3 campos"));
    expect(location()).toHaveFocus();
  });

  it("o que não tem campo na tela aparece escrito no topo", async () => {
    server.draft = view(sampleDraft(), [...issues, { path: "experiences.0.id", message: "Id repetido." }]);
    await setup();
    const list = screen.getByRole("list", { name: "Pendências sem campo nesta tela" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(list).toHaveTextContent("Experiência 1 (Nimbus), id: Id repetido.");
  });

  it("fala de uma lista inteira no plural", async () => {
    server.draft = view(sampleDraft(), [{ path: "identity.links", message: "Confira." }]);
    await setup();
    expect(screen.getByRole("list", { name: "Pendências sem campo nesta tela" })).toHaveTextContent(
      "Dados pessoais, links: Confira.",
    );
  });

  it("a pendência numa posição de uma lista vai para o campo da lista", async () => {
    server.draft = view(sampleDraft(), [{ path: "targets.contracts.0", message: "Confira." }]);
    const { user } = await setup();
    expect(screen.queryByRole("list", { name: "Pendências sem campo nesta tela" })).not.toBeInTheDocument();
    await user.click(button("Falta 1 campo"));
    expect(screen.getByRole("checkbox", { name: "CLT" })).toHaveFocus();
  });

  it("publicar com pendência foca o primeiro campo e não publica", async () => {
    const { user } = await setup();
    await user.click(publishButton());
    await waitFor(() => expect(location()).toHaveFocus());
    expect(publish).not.toHaveBeenCalled();
    expect(location()).toBeEnabled();
  });
});

describe("salvar perfil", () => {
  it("espera o salvamento pendente, publica e vai para o perfil, sem salvar depois", async () => {
    let answer!: () => void;
    save.mockImplementationOnce(
      (version, draft) => new Promise((resolve) => (answer = () => resolve(write(version, draft)))),
    );
    const { user, leave } = await setup();
    await user.type(name(), "!");
    await user.click(publishButton());
    expect(save).toHaveBeenCalledOnce();
    expect(publish).not.toHaveBeenCalled();
    expect(name()).toBeDisabled();
    await act(async () => answer());
    expect(publish).toHaveBeenCalledOnce();
    expect(changed).toHaveBeenCalledOnce();
    expect(push).toHaveBeenCalledExactlyOnceWith("/perfil");
    await leave();
    await new Promise((done) => setTimeout(done, 900));
    expect(save).toHaveBeenCalledOnce();
  });

  it("depois de publicar, voltar mostra o começo", async () => {
    const { user, leave, back } = await setup();
    await user.click(publishButton());
    await waitFor(() => expect(push).toHaveBeenCalled());
    await leave();
    await back();
    expect(button("Editar o perfil atual")).toBeInTheDocument();
  });

  it("uma leitura pedida antes de publicar não traz o rascunho de volta", async () => {
    let answer!: () => void;
    const old = view();
    read.mockImplementationOnce(
      () => new Promise((resolve) => (answer = () => resolve({ ok: true, data: old }))),
    );
    const { user } = await setup();
    await user.click(publishButton());
    await waitFor(() => expect(push).toHaveBeenCalled());
    await act(async () => answer());
    expect(name()).toBeDisabled();
  });

  it("se o salvamento falha, não publica", async () => {
    save.mockResolvedValue({ ok: false, kind: "offline" });
    const { user } = await setup();
    await user.type(name(), "!");
    await user.click(publishButton());
    await waitFor(() => expect(saveState()).toHaveTextContent("Não consegui salvar"));
    expect(publish).not.toHaveBeenCalled();
    expect(name()).toBeEnabled();
  });

  it("recusa do servidor mostra as pendências", async () => {
    publish.mockResolvedValueOnce(
      failure("VALIDATION_ERROR", "O rascunho ainda tem pendências.", 400, [
        { path: "identity.location", message: "Preencha este campo." },
      ]),
    );
    const { user } = await setup();
    await user.click(publishButton());
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Onde moro" })).toHaveFocus());
    expect(push).not.toHaveBeenCalled();
  });

  it("outro erro aparece e dá para tentar outra vez", async () => {
    publish.mockResolvedValueOnce(failure("INTERNAL", "Não deu para salvar."));
    const { user } = await setup();
    await user.click(publishButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Não deu para salvar.");
    // In the bar that stays on top, next to the buttons.
    expect(screen.getByRole("alert").closest("[data-header]")).toContainElement(publishButton());
    expect(publishButton()).not.toHaveAttribute("aria-disabled", "true");
  });
});

describe("descartar", () => {
  const dialog = () => within(screen.getByRole("alertdialog"));

  it("pede confirmação e cancelar não apaga", async () => {
    const { user } = await setup();
    await user.click(button("Descartar rascunho"));
    expect(screen.getByRole("alertdialog")).toHaveTextContent(
      "A revisão será perdida. O perfil salvo continua como está.",
    );
    await user.click(dialog().getByRole("button", { name: "Cancelar" }));
    expect(discard).not.toHaveBeenCalled();
  });

  it("esconder a tela fecha a pergunta", async () => {
    const { user, leave, back } = await setup();
    await user.click(button("Descartar rascunho"));
    await leave();
    await back();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("descarta, vai para o perfil e nada mais salva", async () => {
    const { user, leave } = await setup();
    await user.type(name(), "!");
    await user.click(button("Descartar rascunho"));
    await user.click(dialog().getByRole("button", { name: "Descartar" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/perfil"));
    await leave();
    await new Promise((done) => setTimeout(done, 900));
    expect(save).not.toHaveBeenCalled();
    expect(server.draft).toBeNull();
  });

  it("se falha, avisa e volta a salvar", async () => {
    discard.mockResolvedValueOnce({ ok: false, kind: "offline" });
    const { user } = await setup();
    await user.type(name(), "!");
    await user.click(button("Descartar rascunho"));
    await user.click(dialog().getByRole("button", { name: "Descartar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("A API não está rodando.");
    await saved();
    expect(push).not.toHaveBeenCalled();
  });
});
