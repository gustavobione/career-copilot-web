// A draft that changed somewhere else: another tab, or an import.
import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  button,
  changed,
  discard,
  elsewhere,
  failure,
  name,
  publish,
  publishButton,
  read,
  rename,
  save,
  saveState,
  saved,
  serve,
  server,
  setup,
  start,
  write,
} from "@/app/perfil/editar/editor-server";
import { saveDraft } from "@/lib/api/browser";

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

/** A screen unmounted in a conflict keeps asking before the page closes: not between specs. */
const guards = new Set<EventListenerOrEventListenerObject>();
const listen = window.addEventListener.bind(window);
beforeEach(() => {
  serve();
  vi.spyOn(window, "addEventListener").mockImplementation((type, listener, options) => {
    if (type === "beforeunload") guards.add(listener);
    listen(type, listener, options);
  });
});

afterEach(async () => {
  cleanup();
  // Leaving saves, and only then looks at whether to keep asking.
  await new Promise((done) => setTimeout(done, 0));
  vi.restoreAllMocks();
  guards.forEach((guard) => window.removeEventListener("beforeunload", guard));
  vi.resetAllMocks();
});

const CONFLICT =
  "O rascunho mudou em outra aba ou em uma importação. O que você digitou por último ainda não foi salvo.";
const UPDATED = "O rascunho foi atualizado.";
const onServer = () => server.draft!.draft.profile.identity;
const location = () => screen.getByRole("textbox", { name: "Onde moro" });
const conflict = () => screen.findByText(CONFLICT, {}, { timeout: 3000 });
const noConflict = () => expect(screen.queryByText(CONFLICT)).not.toBeInTheDocument();
const pause = () => act(() => new Promise<void>((done) => setTimeout(done, 1000)));
const failed = () => waitFor(() => expect(saveState()).toHaveTextContent("Não consegui salvar"), { timeout: 3000 });
const leaving = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

/** A save that the server takes, but whose answer never arrives. */
const loseTheAnswer = () =>
  save.mockImplementationOnce(async (version, draft) => {
    await write(version, draft);
    return { ok: false, kind: "offline" };
  });

/** A save that waits to be let through. */
function slowSave() {
  let go!: () => void;
  const open = new Promise<void>((done) => (go = done));
  save.mockImplementationOnce(async (version, draft) => {
    await open;
    return write(version, draft);
  });
  return () => act(async () => go());
}

describe("a resposta de um salvamento se perde", () => {
  it("o próximo salvamento reconhece o que chegou e segue em silêncio", async () => {
    loseTheAnswer();
    const { user } = await setup();
    await user.type(name(), "!");
    await failed();
    await user.type(location(), "?");
    await saved();
    noConflict();
    expect(screen.queryByText(UPDATED)).not.toBeInTheDocument();
    expect(onServer()).toMatchObject({ name: "Ana Exemplo!", location: location().getAttribute("value") });
    expect(name()).toHaveValue("Ana Exemplo!");
    // Two saves and their waits take 3 s alone: the whole suite can pass the default 5 s.
  }, 15_000);

  it("voltar à tela também", async () => {
    loseTheAnswer();
    const { user, leave, back } = await setup();
    await user.type(name(), "!");
    await failed();
    await leave();
    await back();
    await saved();
    noConflict();
    expect(screen.queryByText(UPDATED)).not.toBeInTheDocument();
    expect(name()).toHaveValue("Ana Exemplo!");
  });
});

describe("salvar quando o rascunho mudou em outro lugar", () => {
  it.each([
    ["sem digitar mais nada", ""],
    ["digitando enquanto isso", " Souza"],
  ])("%s: avisa, bloqueia e não salva nada", async (_, more) => {
    const let_ = slowSave();
    const { user } = await setup();
    rename("Bia Exemplo");
    await user.type(name(), "!");
    await waitFor(() => expect(save).toHaveBeenCalledOnce(), { timeout: 3000 });
    if (more) await user.type(name(), more);
    await let_();

    const alert = (await conflict()).closest<HTMLElement>('[role="alert"]')!;
    expect(alert).toHaveFocus();
    expect(name()).toHaveValue(`Ana Exemplo!${more}`);
    expect(name()).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Salvar perfil" })).not.toBeInTheDocument();
    expect(saveState()).toHaveTextContent("Não salvo");
    expect(within(alert).getByRole("button", { name: "Ficar com a minha" })).toHaveAccessibleDescription(
      "Ficar com a sua apaga o que mudou lá.",
    );
    expect(leaving()).toBe(true);
    await pause();
    expect(save).toHaveBeenCalledOnce();
    expect(onServer().name).toBe("Bia Exemplo");
  });

  async function inConflict() {
    const view = await setup();
    rename("Bia Exemplo");
    await view.user.type(name(), "!");
    await conflict();
    return view;
  }

  it('"Carregar a versão nova" traz a do servidor', async () => {
    const { user } = await inConflict();
    await user.click(button("Carregar a versão nova"));
    expect(name()).toHaveValue("Bia Exemplo");
    expect(name()).toBeEnabled();
    expect(saveState()).toHaveFocus();
    noConflict();
    expect(leaving()).toBe(false);
    await pause();
    expect(onServer().name).toBe("Bia Exemplo");
    expect(publishButton()).toBeEnabled();
  });

  it('"Ficar com a minha" salva por cima', async () => {
    const { user } = await inConflict();
    await user.click(button("Ficar com a minha"));
    expect(saveState()).toHaveFocus();
    await saved();
    noConflict();
    expect(name()).toHaveValue("Ana Exemplo!");
    expect(name()).toBeEnabled();
    expect(onServer().name).toBe("Ana Exemplo!");
    expect(leaving()).toBe(false);
  });

  it("se mudou de novo antes da escolha, pergunta outra vez, com a mais nova", async () => {
    const { user } = await inConflict();
    rename("Caio Exemplo");
    await user.click(button("Ficar com a minha"));
    await conflict();
    expect(onServer().name).toBe("Caio Exemplo");
    await user.click(button("Carregar a versão nova"));
    expect(name()).toHaveValue("Caio Exemplo");
  });

  it("sair e voltar continua perguntando", async () => {
    const { leave, back, user } = await inConflict();
    await leave();
    rename("Caio Exemplo");
    await back();
    await conflict();
    await user.click(button("Carregar a versão nova"));
    expect(name()).toHaveValue("Caio Exemplo");
  });

  it("se não dá para ler a outra versão, só falha, e dá para tentar de novo", async () => {
    const { user } = await setup();
    rename("Bia Exemplo");
    read.mockResolvedValueOnce({ ok: false, kind: "offline" });
    await user.type(name(), "!");
    await failed();
    noConflict();
    expect(name()).toHaveValue("Ana Exemplo!");
    expect(name()).toBeEnabled();
    await user.click(button("Tentar de novo"));
    await conflict();
  });
});

describe("voltar à tela", () => {
  it("sem nada por salvar, carrega a versão nova e avisa", async () => {
    const { leave, back } = await setup();
    await leave();
    rename("Bia Exemplo");
    await back();
    expect(name()).toHaveValue("Bia Exemplo");
    expect(screen.getByText(UPDATED)).toHaveAttribute("aria-live", "polite");
    noConflict();
  });

  it("um salvamento que falhou mais uma importação: pergunta, não carrega", async () => {
    save.mockResolvedValueOnce({ ok: false, kind: "offline" });
    const { user, leave, back } = await setup();
    await user.type(name(), "!");
    await leave();
    elsewhere((draft) => (draft.profile.identity.name = "Bia Exemplo"));
    await back();
    await conflict();
    expect(name()).toHaveValue("Ana Exemplo!");
    expect(onServer().name).toBe("Bia Exemplo");
  });

  it("se a leitura falha, fica tudo como está e o salvamento pode ser tentado", async () => {
    save.mockResolvedValue({ ok: false, kind: "offline" });
    const { user, leave, back } = await setup();
    await user.type(name(), "!");
    await leave();
    read.mockResolvedValueOnce({ ok: false, kind: "offline" });
    await back();
    await failed();
    noConflict();
    expect(name()).toHaveValue("Ana Exemplo!");
    save.mockImplementation(write);
    await user.click(button("Tentar de novo"));
    await saved();
    expect(onServer().name).toBe("Ana Exemplo!");
  });

  async function returnDuringASave() {
    const let_ = slowSave();
    const view = await setup();
    await view.user.type(name(), "!");
    await view.leave();
    await view.back();
    return { ...view, let_ };
  }

  it("publicar enquanto a releitura espera: publica, sem reler", async () => {
    const { user, let_ } = await returnDuringASave();
    const reads = read.mock.calls.length;
    await user.click(publishButton());
    await let_();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/perfil"));
    expect(read).toHaveBeenCalledTimes(reads);
  });

  it("descartar enquanto a releitura espera: descarta, sem reler", async () => {
    const { user, let_ } = await returnDuringASave();
    const reads = read.mock.calls.length;
    await user.click(button("Descartar rascunho"));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Descartar" }));
    await let_();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/perfil"));
    expect(discard).toHaveBeenCalledOnce();
    expect(read).toHaveBeenCalledTimes(reads);
  });

  it("um descarte que falha depois disso deixa o salvamento ligado", async () => {
    discard.mockResolvedValueOnce({ ok: false, kind: "offline" });
    const { user, let_ } = await returnDuringASave();
    await user.click(button("Descartar rascunho"));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Descartar" }));
    await let_();
    await user.type(name(), "?");
    await saved();
    expect(onServer().name).toBe("Ana Exemplo!?");
  });
});

describe("publicar um rascunho que mudou", () => {
  it("não publica, carrega a versão nova e avisa junto dos botões", async () => {
    const { user } = await setup();
    rename("Bia Exemplo");
    await user.click(publishButton());
    const alert = (await screen.findByText("O rascunho mudou. Confira antes de salvar.")).closest<HTMLElement>(
      "[data-header]",
    )!;
    expect(within(alert).getByRole("button", { name: "Salvar perfil" })).toBeEnabled();
    expect(name()).toHaveValue("Bia Exemplo");
    expect(server.draft).not.toBeNull();
    expect(changed).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();

    await user.click(publishButton());
    await waitFor(() => expect(push).toHaveBeenCalledWith("/perfil"));
    expect(publish).toHaveBeenCalledTimes(2);
  });
});

describe('"Editar o perfil atual"', () => {
  it("com um rascunho em andamento, abre ele em vez de trocar", async () => {
    const draft = server.draft!;
    server.draft = null;
    const { user } = await setup();
    server.draft = draft;
    rename("Bia Exemplo");
    await user.click(button("Editar o perfil atual"));
    expect(name()).toHaveValue("Bia Exemplo");
    expect(screen.getByText("Já havia um rascunho em andamento.")).toBeInTheDocument();
    expect(start).not.toHaveBeenCalled();
  });

  it("se não dá para saber se há um, não começa", async () => {
    server.draft = null;
    const { user } = await setup();
    read.mockResolvedValueOnce(failure("INTERNAL", "Falhou."));
    await user.click(button("Editar o perfil atual"));
    expect(screen.getByRole("alert")).toHaveTextContent("Falhou.");
    expect(start).not.toHaveBeenCalled();
  });
});

it("o salvamento diz qual versão viu", async () => {
  const { user } = await setup();
  await user.type(name(), "!");
  await saved();
  expect(vi.mocked(saveDraft).mock.calls[0][0]).toBe("v1");
});
