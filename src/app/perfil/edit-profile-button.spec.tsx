import { Activity } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { profileChangedAction } from "@/app/perfil/actions";
import { EditProfileButton } from "@/app/perfil/edit-profile-button";
import { getDraft, startDraft, type ApiError, type ProfileDraftView } from "@/lib/api/browser";

vi.mock("@/lib/api/browser", () => ({ getDraft: vi.fn(), startDraft: vi.fn() }));
vi.mock("@/app/perfil/actions", () => ({ profileChangedAction: vi.fn() }));
const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const read = vi.mocked(getDraft);
const start = vi.mocked(startDraft);
const changed = vi.mocked(profileChangedAction);

const ok = { ok: true, data: {} as ProfileDraftView } as const;
function failure(code: ApiError["code"], message: string) {
  return { ok: false, kind: "error", status: 500, error: { code, message } } as const;
}
const missing = failure("NOT_FOUND", "Nenhum rascunho em andamento.");
const button = () => screen.getByRole("button", { name: /Editar perfil|Abrindo/ });

const shown = (mode: "visible" | "hidden") => (
  <Activity mode={mode}>
    <EditProfileButton />
  </Activity>
);

function setup() {
  const user = userEvent.setup();
  const view = render(shown("visible"));
  const leave = () => act(async () => view.rerender(shown("hidden")));
  const back = () => act(async () => view.rerender(shown("visible")));
  return { user, leave, back };
}

beforeEach(() => {
  read.mockResolvedValue(missing);
  start.mockResolvedValue(ok);
  changed.mockResolvedValue();
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("EditProfileButton", () => {
  it("sem rascunho começa um a partir do perfil e vai para a edição", async () => {
    const { user } = setup();
    await user.click(button());
    expect(start).toHaveBeenCalledExactlyOnceWith("PROFILE");
    expect(push).toHaveBeenCalledExactlyOnceWith("/perfil/editar");
    expect(changed).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("com um rascunho vai para ele sem começar outro", async () => {
    read.mockResolvedValue(ok);
    const { user } = setup();
    await user.click(button());
    expect(start).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledExactlyOnceWith("/perfil/editar");
    expect(changed).toHaveBeenCalledOnce();
  });

  it.each([
    ["a leitura falha", () => read.mockResolvedValue(failure("INTERNAL", "Erro interno.")), "Erro interno."],
    ["a API está fora", () => read.mockResolvedValue({ ok: false, kind: "offline" }), "A API não está rodando."],
    ["a resposta é estranha", () => read.mockRejectedValue(new Error("x")), "Resposta inesperada da API."],
    ["começar falha", () => start.mockResolvedValue(failure("NOT_FOUND", "Nenhum perfil cadastrado.")), "Nenhum perfil cadastrado."],
  ])("se %s, diz o motivo junto do botão e fica", async (_, arrange, message) => {
    arrange();
    const { user } = setup();
    await user.click(button());
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(push).not.toHaveBeenCalled();
    expect(button()).toHaveTextContent("Editar perfil");
    expect(button()).toHaveFocus();
  });

  it("a leitura que falha não começa um rascunho por cima", async () => {
    read.mockResolvedValue(failure("INTERNAL", "Erro interno."));
    const { user } = setup();
    await user.click(button());
    expect(start).not.toHaveBeenCalled();
  });

  it("enquanto abre, não aceita outro clique e mantém o foco", async () => {
    let answer!: () => void;
    read.mockImplementation(() => new Promise((resolve) => (answer = () => resolve(ok))));
    const { user } = setup();
    await user.click(button());
    await user.click(button());
    expect(read).toHaveBeenCalledOnce();
    expect(button()).toHaveTextContent("Abrindo…");
    expect(button()).toHaveAttribute("aria-disabled", "true");
    expect(button()).toHaveFocus();
    await act(async () => answer());
    expect(push).toHaveBeenCalledOnce();
  });

  it("voltar para a tela não mostra o erro antigo", async () => {
    read.mockResolvedValue({ ok: false, kind: "offline" });
    const { user, leave, back } = setup();
    await user.click(button());
    await leave();
    await back();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("quem saiu antes da resposta não é levado à edição", async () => {
    let answer!: () => void;
    read.mockImplementation(() => new Promise((resolve) => (answer = () => resolve(ok))));
    const { user, leave, back } = setup();
    await user.click(button());
    await leave();
    await act(async () => answer());
    expect(push).not.toHaveBeenCalled();
    expect(changed).toHaveBeenCalledOnce();
    await back();
    expect(button()).toHaveTextContent("Editar perfil");
    expect(button()).not.toHaveAttribute("aria-disabled", "true");
  });
});
