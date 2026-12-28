import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CvImport } from "@/app/perfil/importar/cv-import";
import {
  getLlmStatus,
  importCv,
  readCvPdf,
  startDraft,
  type ApiResult,
  type ApiError,
  type CvText,
  type ProfileDraftView,
} from "@/lib/api/browser";

vi.mock("@/lib/api/browser", () => ({
  getLlmStatus: vi.fn(),
  readCvPdf: vi.fn(),
  importCv: vi.fn(),
  startDraft: vi.fn(),
}));
const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const status = vi.mocked(getLlmStatus);
const read = vi.mocked(readCvPdf);
const send = vi.mocked(importCv);
const start = vi.mocked(startDraft);

const connected = { ok: true, data: { connected: true, message: "Claude conectado." } } as const;
const disconnected = {
  ok: true,
  data: { connected: false, reason: "LOGGED_OUT", message: "Entre no Claude Code." },
} as const;
const done = { ok: true, data: {} as ProfileDraftView } as const;

function failure(code: ApiError["code"], message: string, status = 500): ApiResult<never> {
  return { ok: false, kind: "error", status, error: { code, message } };
}

function cvText(name: string): CvText {
  const english = name.startsWith("en");
  return {
    lang: english ? "en" : "pt-BR",
    text: `[NOME_1]\n[EMAIL_1]\nTexto de ${name} na Nimbus`,
    hidden: [
      { placeholder: "[NOME_1]", value: "Ana Exemplo", kind: "NOME" },
      { placeholder: "[EMAIL_1]", value: "ana@example.com", kind: "EMAIL" },
    ],
    identity: { name: "Ana Exemplo", location: "", email: "ana@example.com", phone: "", links: [] },
  };
}

function pdf(name: string, content: BlobPart = "%PDF") {
  return new File([content], name, { type: "application/pdf" });
}

/** Never answers, but rejects when aborted, as `fetch` does. */
function hang(signal?: AbortSignal) {
  return new Promise<never>((_, reject) => {
    signal?.addEventListener("abort", () => reject(new DOMException("", "AbortError")));
  });
}

const button = (name: RegExp | string) => screen.getByRole("button", { name });
const queryButton = (name: RegExp | string) => screen.queryByRole("button", { name });
const heading = (name: string) => screen.getByRole("heading", { level: 2, name });
const textOf = (name: string) =>
  screen.getByRole<HTMLTextAreaElement>("textbox", { name: `Texto que vai ao Claude — ${name}` });
const sendButton = () => button(/^Enviar \d+ CVs? ao Claude$/);
const sentNames = () => send.mock.calls.map(([body]) => body.fileName);
/** What the screen says about one file. */
const fileRow = (name: string) => screen.getByRole("heading", { name }).closest("li")!;

function setup(props: { hasProfile?: boolean; hasDraft?: boolean } = {}) {
  const user = userEvent.setup();
  const view = render(<CvImport hasProfile={false} hasDraft={false} {...props} />);
  return { user, ...view };
}

async function review(names = ["qa.pdf"], props?: Parameters<typeof setup>[0]) {
  const view = setup(props);
  await view.user.upload(
    screen.getByLabelText("CVs em PDF"),
    names.map((name) => pdf(name)),
  );
  await view.user.click(button(/^Ler/));
  for (const name of names) await waitFor(() => expect(textOf(name)).toBeInTheDocument());
  await waitFor(() => expect(sendButton()).not.toHaveAttribute("aria-disabled", "true"));
  return view;
}

beforeEach(() => {
  status.mockResolvedValue(connected);
  read.mockImplementation(async (file) => ({ ok: true, data: cvText(file.name) }));
  start.mockResolvedValue(done);
  send.mockResolvedValue(done);
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("1. escolher", () => {
  it("mostra que o Claude está conectado e não envia nada", async () => {
    setup();
    expect(await screen.findByText("Claude conectado.")).toBeInTheDocument();
    expect(button(/^Ler/)).toBeDisabled();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Continuar a revisão" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("CVs em PDF")).toHaveAttribute("multiple");
    expect(screen.getByLabelText("CVs em PDF")).toHaveAttribute("accept", ".pdf,application/pdf");
  });

  it('sem conexão mostra o motivo e "Tentar de novo" pergunta outra vez', async () => {
    status.mockResolvedValueOnce(disconnected);
    const { user } = setup();
    expect(await screen.findByText("Entre no Claude Code.")).toBeInTheDocument();

    await user.click(button("Tentar de novo"));
    expect(await screen.findByText("Claude conectado.")).toBeInTheDocument();
    expect(status).toHaveBeenCalledTimes(2);
  });

  it("com rascunho avisa que ele será substituído e deixa continuar", () => {
    setup({ hasDraft: true });
    expect(screen.getByText(/substitui esse rascunho/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continuar a revisão" })).toHaveAttribute(
      "href",
      "/perfil/editar",
    );
  });

  it("com perfil, começa do zero por padrão", async () => {
    const { user } = await review(["qa.pdf"], { hasProfile: true });
    await user.click(sendButton());
    await waitFor(() => expect(send).toHaveBeenCalled());
    expect(start).toHaveBeenCalledExactlyOnceWith("EMPTY", expect.any(AbortSignal));
  });

  it("com perfil, pode juntar ao atual", async () => {
    const { user } = setup({ hasProfile: true });
    expect(screen.getByRole("radio", { name: "Começar do zero" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "Juntar ao perfil atual" }));
    await user.upload(screen.getByLabelText("CVs em PDF"), pdf("qa.pdf"));
    await user.click(button(/^Ler/));
    await screen.findByRole("textbox", { name: /qa\.pdf/ });
    await user.click(sendButton());
    await waitFor(() => expect(start).toHaveBeenCalledWith("PROFILE", expect.any(AbortSignal)));
  });
});

describe("2. conferir", () => {
  it("lê um PDF por vez e só envia depois de todos", async () => {
    let answer!: (result: ApiResult<CvText>) => void;
    read.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const { user } = setup();
    await user.upload(screen.getByLabelText("CVs em PDF"), [pdf("a.pdf"), pdf("b.pdf")]);
    await user.click(button("Ler 2 PDFs"));

    expect(heading("Conferir o texto")).toHaveFocus();
    expect(read).toHaveBeenCalledOnce();
    expect(fileRow("b.pdf")).toHaveTextContent("Lendo…");
    expect(screen.getByRole("button", { name: /^Enviar/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(button("Ocultar")).toBeDisabled();

    answer({ ok: true, data: cvText("a.pdf") });
    await waitFor(() => expect(textOf("b.pdf")).toBeInTheDocument());
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("mostra o que sai, o que foi ocultado e nada é enviado antes do clique", async () => {
    await review();
    expect(textOf("qa.pdf")).toHaveValue("[NOME_1]\n[EMAIL_1]\nTexto de qa.pdf na Nimbus");
    expect(textOf("qa.pdf")).toHaveAttribute("spellcheck", "false");
    expect(screen.getByRole("combobox", { name: "Idioma de qa.pdf" })).toHaveValue("pt-BR");
    expect(fileRow("qa.pdf")).toHaveTextContent("Nome encontrado: Ana Exemplo");
    expect(fileRow("qa.pdf")).toHaveTextContent("[EMAIL_1]");
    expect(fileRow("qa.pdf")).toHaveTextContent("ana@example.com");
    expect(screen.getByText("Seu nome, contatos e links não são enviados.")).toBeInTheDocument();
    expect(sendButton()).toHaveTextContent("Enviar 1 CV ao Claude");
    expect(start).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('sem nome achado, manda usar "Ocultar também"', async () => {
    const data = cvText("qa.pdf");
    read.mockResolvedValue({
      ok: true,
      data: { ...data, identity: { ...data.identity, name: "" } },
    });
    await review();
    expect(fileRow("qa.pdf")).toHaveTextContent("Nenhum nome foi achado");
    expect(fileRow("qa.pdf")).toHaveTextContent("Ocultar também");
    expect(fileRow("qa.pdf")).not.toHaveTextContent("Nome encontrado");
  });

  it('"Ocultar também" muda o texto enviado e a lista hidden', async () => {
    const { user } = await review(["qa.pdf", "en.pdf"]);
    await user.type(screen.getByRole("textbox", { name: "Ocultar também" }), "nimbus{Enter}");
    expect(textOf("qa.pdf").value).toContain("Texto de qa.pdf na [OUTRO_1]");
    expect(textOf("en.pdf").value).toContain("Texto de en.pdf na [OUTRO_1]");

    await user.click(sendButton());
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    const [body] = send.mock.calls[0];
    expect(body.text).toContain("[OUTRO_1]");
    expect(body.text).not.toContain("Nimbus");
    expect(body.hidden).toContainEqual({
      placeholder: "[OUTRO_1]",
      value: "Nimbus",
      kind: "OUTRO",
    });
  });

  it("avisa quando o termo não está em nenhum CV", async () => {
    const { user } = await review();
    await user.type(screen.getByRole("textbox", { name: "Ocultar também" }), "Zeta{Enter}");
    // On the screen, and announced.
    expect(screen.getAllByText('Não achei "Zeta" em nenhum CV.')).toHaveLength(2);
    expect(screen.getByRole("status")).toHaveTextContent('Não achei "Zeta" em nenhum CV.');
    expect(screen.getByRole("textbox", { name: "Ocultar também" })).toHaveValue("Zeta");
  });

  it("envia o texto editado e o idioma trocado, sem mudar hidden", async () => {
    const { user } = await review();
    await user.clear(textOf("qa.pdf"));
    await user.type(textOf("qa.pdf"), "Só isto");
    await user.selectOptions(screen.getByRole("combobox", { name: "Idioma de qa.pdf" }), "en");
    await user.click(sendButton());
    await waitFor(() => expect(send).toHaveBeenCalled());
    const { hidden, identity } = cvText("qa.pdf");
    expect(send.mock.calls[0][0]).toEqual({
      hidden,
      identity,
      fileName: "qa.pdf",
      lang: "en",
      text: "Só isto",
    });
  });

  it.each([
    ["  ", "O texto está vazio."],
    ["a".repeat(60_001), "O texto passa de 60 mil caracteres."],
  ])("texto inválido bloqueia o envio (%#)", async (value, message) => {
    const data = cvText("qa.pdf");
    read.mockResolvedValue({ ok: true, data: { ...data, text: value } });
    const { user } = setup();
    await user.upload(screen.getByLabelText("CVs em PDF"), pdf("qa.pdf"));
    await user.click(button(/^Ler/));
    await screen.findByRole("textbox", { name: /qa\.pdf/ });
    expect(textOf("qa.pdf")).toHaveAccessibleDescription(message);
    expect(textOf("qa.pdf")).toHaveAttribute("aria-invalid", "true");
    await waitFor(() => expect(status).toHaveBeenCalled());
    await user.click(sendButton());
    expect(sendButton()).toHaveAttribute("aria-disabled", "true");
    expect(sendButton()).toHaveAccessibleDescription(/Corrija o texto com aviso/);
    expect(start).not.toHaveBeenCalled();
  });

  it("arquivo com erro 422 mostra o motivo e não impede o outro", async () => {
    read.mockImplementation(async (file) =>
      file.name === "ruim.pdf"
        ? failure("PDF_UNREADABLE", "O PDF tem senha.", 422)
        : { ok: true, data: cvText(file.name) },
    );
    const { user } = setup();
    await user.upload(screen.getByLabelText("CVs em PDF"), [pdf("ruim.pdf"), pdf("qa.pdf")]);
    await user.click(button(/^Ler/));
    await screen.findByRole("textbox", { name: /qa\.pdf/ });
    expect(fileRow("ruim.pdf")).toHaveTextContent("O PDF tem senha.");

    await user.click(sendButton());
    await waitFor(() => expect(sentNames()).toEqual(["qa.pdf"]));
  });

  it("recusa o PDF acima de 5 MB sem chamar a API, e separa nomes iguais", async () => {
    const { user } = setup();
    await user.upload(screen.getByLabelText("CVs em PDF"), [
      pdf("cv.pdf", new Uint8Array(5 * 1024 * 1024 + 1)),
      pdf("cv.pdf", new Uint8Array(5 * 1024 * 1024)),
    ]);
    await user.click(button(/^Ler/));
    await screen.findByRole("textbox", { name: /^Texto que vai/ });
    expect(screen.getByText("O PDF tem mais de 5 MB.")).toBeInTheDocument();
    expect(read).toHaveBeenCalledOnce();
    expect(screen.getAllByRole("heading", { name: "cv.pdf" })).toHaveLength(2);
  });

  it("voltar e escolher de novo troca a lista", async () => {
    const { user } = await review(["a.pdf"]);
    await user.click(button("Voltar"));
    expect(heading("Escolher os CVs")).toHaveFocus();
    expect(refresh).toHaveBeenCalled();
    await user.upload(screen.getByLabelText("CVs em PDF"), pdf("b.pdf"));
    await user.click(button(/^Ler/));
    await screen.findByRole("textbox", { name: /b\.pdf/ });
    expect(screen.queryByRole("heading", { name: "a.pdf" })).not.toBeInTheDocument();
  });

  it("voltar sem escolher mantém o texto editado, sem ler de novo", async () => {
    const { user } = await review();
    await user.type(textOf("qa.pdf"), " mais");
    await user.click(button("Voltar"));
    await user.click(button("Continuar"));
    expect(textOf("qa.pdf").value).toMatch(/ mais$/);
    expect(read).toHaveBeenCalledOnce();
  });

  it("sem Claude o envio fica desativado, com o motivo", async () => {
    status.mockResolvedValue(disconnected);
    const { user } = setup();
    await user.upload(screen.getByLabelText("CVs em PDF"), pdf("qa.pdf"));
    await user.click(button(/^Ler/));
    await screen.findByRole("textbox", { name: /qa\.pdf/ });
    expect(screen.getByText("Entre no Claude Code.")).toBeInTheDocument();
    expect(sendButton()).toHaveAttribute("aria-disabled", "true");
    // Said again next to the button: the list above it may be long.
    expect(sendButton()).toHaveAccessibleDescription(/Conecte o Claude para enviar/);
    await user.click(sendButton());
    expect(start).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();

    status.mockResolvedValue(connected);
    await user.click(button("Tentar de novo"));
    await waitFor(() => expect(sendButton()).not.toHaveAttribute("aria-disabled", "true"));
  });
});

describe("3. organizar", () => {
  it("envia o português primeiro, um por vez, e leva à revisão", async () => {
    let answer!: (result: ApiResult<ProfileDraftView>) => void;
    send.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const { user } = await review(["en.pdf", "qa.pdf"]);
    await user.click(sendButton());

    expect(await screen.findByRole("heading", { name: "Organizar", level: 2 })).toHaveFocus();
    expect(sentNames()).toEqual(["qa.pdf"]);
    expect(screen.getByRole("status")).toHaveTextContent("Organizando qa.pdf (1 de 2)…");
    expect(fileRow("qa.pdf")).toHaveTextContent("Organizando…");
    expect(fileRow("en.pdf")).toHaveTextContent("Na fila");
    expect(screen.queryByRole("link", { name: "Revisar o perfil" })).not.toBeInTheDocument();
    expect(queryButton("Tentar os que faltam")).not.toBeInTheDocument();

    answer(done);
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("2 de 2 prontos."));
    expect(sentNames()).toEqual(["qa.pdf", "en.pdf"]);
    expect(start).toHaveBeenCalledOnce();
    expect(fileRow("en.pdf")).toHaveTextContent("Pronto");
    expect(screen.getByRole("link", { name: "Revisar o perfil" })).toHaveAttribute(
      "href",
      "/perfil/editar",
    );
    expect(queryButton("Cancelar")).not.toBeInTheDocument();
    expect(heading("Organizar")).toHaveFocus();
  });

  it("se o rascunho não começa, nada é enviado e o motivo aparece", async () => {
    start.mockResolvedValue(failure("NOT_FOUND", "Nenhum perfil cadastrado.", 404));
    const { user } = await review();
    await user.click(sendButton());
    expect(await screen.findByText("Nenhum perfil cadastrado.")).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
    expect(heading("Conferir o texto")).toBeInTheDocument();
  });

  it.each([
    ["LLM_LIMIT", failure("LLM_LIMIT", "O limite do plano acabou.", 429), "O limite do plano acabou."],
    ["LLM_UNAVAILABLE", failure("LLM_UNAVAILABLE", "Claude desconectado.", 503), "Claude desconectado."],
    ["offline", { ok: false, kind: "offline" } as const, "A API não está rodando."],
  ])('%s no segundo arquivo para a fila e "Tentar os que faltam" envia só os pendentes', async (_, result, reason) => {
    send.mockResolvedValueOnce(done).mockResolvedValueOnce(result);
    const { user } = await review(["a.pdf", "b.pdf", "c.pdf"]);
    await user.click(sendButton());

    const retry = await screen.findByRole("button", { name: "Tentar os que faltam" });
    expect(screen.getByRole("alert")).toHaveTextContent(reason);
    expect(screen.getByRole("status")).toHaveTextContent("1 de 3 prontos.");
    expect(sentNames()).toEqual(["a.pdf", "b.pdf"]);
    expect(fileRow("b.pdf")).toHaveTextContent("Falta enviar");
    expect(fileRow("c.pdf")).toHaveTextContent("Falta enviar");
    expect(screen.getByRole("link", { name: "Revisar o perfil" })).toBeInTheDocument();

    send.mockClear();
    send.mockResolvedValue(done);
    await waitFor(() => expect(retry).not.toHaveAttribute("aria-disabled", "true"));
    await user.click(retry);
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("3 de 3 prontos."));
    expect(sentNames()).toEqual(["b.pdf", "c.pdf"]);
    // Starting again would erase what is ready.
    expect(start).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("depois de LLM_UNAVAILABLE pergunta o status de novo, também ao voltar à janela", async () => {
    send.mockResolvedValue(failure("LLM_UNAVAILABLE", "Claude desconectado.", 503));
    const { user } = await review();
    status.mockClear();
    status.mockResolvedValue(disconnected);
    await user.click(sendButton());

    expect(await screen.findByText("Entre no Claude Code.")).toBeInTheDocument();
    expect(status).toHaveBeenCalledOnce();
    expect(button("Tentar os que faltam")).toHaveAttribute("aria-disabled", "true");

    status.mockResolvedValue(connected);
    act(() => void window.dispatchEvent(new Event("focus")));
    await waitFor(() =>
      expect(button("Tentar os que faltam")).not.toHaveAttribute("aria-disabled", "true"),
    );
  });

  it("outro erro marca o arquivo e segue para o próximo", async () => {
    send.mockResolvedValueOnce(failure("LLM_FAILED", "O Claude demorou demais.", 504));
    const { user } = await review(["a.pdf", "b.pdf"]);
    await user.click(sendButton());

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("1 de 2 prontos."));
    expect(sentNames()).toEqual(["a.pdf", "b.pdf"]);
    expect(fileRow("a.pdf")).toHaveTextContent("Erro");
    expect(fileRow("a.pdf")).toHaveTextContent("O Claude demorou demais.");

    send.mockClear();
    await user.click(button("Tentar os que faltam"));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("2 de 2 prontos."));
    expect(sentNames()).toEqual(["a.pdf"]);
    expect(fileRow("a.pdf")).not.toHaveTextContent("O Claude demorou demais.");
  });

  it("uma falha inesperada não trava a fila", async () => {
    send.mockRejectedValueOnce(new SyntaxError("Unexpected token"));
    const { user } = await review(["a.pdf", "b.pdf"]);
    await user.click(sendButton());
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("1 de 2 prontos."));
    expect(fileRow("a.pdf")).toHaveTextContent("Resposta inesperada da API.");
  });

  it("cancelar aborta a chamada, para a fila e deixa o arquivo pendente", async () => {
    send.mockImplementation((_, signal) => hang(signal));
    const { user } = await review(["a.pdf", "b.pdf"]);
    await user.click(sendButton());
    await waitFor(() => expect(send).toHaveBeenCalledOnce());

    await user.click(button("Cancelar"));
    expect(send.mock.calls[0][1]!.aborted).toBe(true);
    await screen.findByRole("button", { name: "Tentar os que faltam" });
    expect(send).toHaveBeenCalledOnce();
    expect(fileRow("a.pdf")).toHaveTextContent("Falta enviar");
    expect(screen.getByRole("status")).toHaveTextContent("Envio cancelado. 0 de 2 prontos.");
    expect(screen.getByRole("status")).not.toHaveClass("sr-only");
    expect(screen.queryByRole("link", { name: "Revisar o perfil" })).not.toBeInTheDocument();
    expect(heading("Organizar")).toHaveFocus();
  });

  it("sair da tela aborta a chamada", async () => {
    send.mockImplementation((_, signal) => hang(signal));
    const { user, unmount } = await review();
    await user.click(sendButton());
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
    unmount();
    expect(send.mock.calls[0][1]!.aborted).toBe(true);
  });

  it("pede confirmação para sair só enquanto envia", async () => {
    send.mockImplementation((_, signal) => hang(signal));
    const leaving = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const { user } = await review();
    expect(leaving()).toBe(false);
    await user.click(sendButton());
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
    expect(leaving()).toBe(true);
    await user.click(button("Cancelar"));
    await screen.findByRole("button", { name: "Tentar os que faltam" });
    expect(leaving()).toBe(false);
  });

  it("depois de terminar, dá para importar outros PDFs, perguntando de novo pelo rascunho", async () => {
    const { user, rerender } = await review();
    await user.click(sendButton());
    await user.click(await screen.findByRole("button", { name: "Importar outros PDFs" }));
    expect(heading("Escolher os CVs")).toHaveFocus();
    expect(button(/^Ler/)).toBeDisabled();
    expect(refresh).toHaveBeenCalledOnce();

    // What the refreshed page passes down.
    rerender(<CvImport hasProfile={false} hasDraft />);
    expect(screen.getByRole("link", { name: "Continuar a revisão" })).toBeInTheDocument();
  });

  it("não mostra os valores ocultos depois do envio", async () => {
    const { user, container } = await review();
    await user.click(sendButton());
    await screen.findByRole("link", { name: "Revisar o perfil" });
    expect(within(container).queryByText(/ana@example\.com/)).not.toBeInTheDocument();
  });
});
