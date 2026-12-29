import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { profileChangedAction } from "@/app/perfil/actions";
import { CvImport } from "@/app/perfil/importar/cv-import";
import {
  getLlmStatus,
  getHiddenTerms,
  importCv,
  readCvPdf,
  removeHiddenTerm,
  startDraft,
  getDraft,
  type ApiResult,
  type ApiError,
  type CvText,
  type ProfileDraftView,
} from "@/lib/api/browser";

vi.mock("@/lib/api/browser", () => ({
  getLlmStatus: vi.fn(),
  getHiddenTerms: vi.fn(),
  removeHiddenTerm: vi.fn(),
  readCvPdf: vi.fn(),
  importCv: vi.fn(),
  startDraft: vi.fn(),
  getDraft: vi.fn(),
}));
vi.mock("@/app/perfil/actions", () => ({ profileChangedAction: vi.fn() }));
const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const changed = vi.mocked(profileChangedAction);
const status = vi.mocked(getLlmStatus);
const read = vi.mocked(readCvPdf);
const send = vi.mocked(importCv);
const start = vi.mocked(startDraft);
const current = vi.mocked(getDraft);
const stored = vi.mocked(getHiddenTerms);
const takeBack = vi.mocked(removeHiddenTerm);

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

function termList(...values: string[]) {
  return { ok: true, data: { terms: values.map((value, index) => ({ id: index + 1, value })) } } as const;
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

type Props = { hasProfile?: boolean; hasDraft?: boolean; draftUnreadable?: boolean };

/** The screen with what one read of the page answered. */
const screenWith = ({ hasProfile = false, hasDraft = false, draftUnreadable = false }: Props) => (
  <CvImport page={{ hasProfile, hasDraft, draftUnreadable }} />
);

function setup(props: Props = {}) {
  const user = userEvent.setup();
  const view = render(screenWith(props));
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
  changed.mockResolvedValue();
  current.mockResolvedValue(failure("NOT_FOUND", "Nenhum rascunho em andamento.", 404));
  send.mockResolvedValue(done);
  stored.mockResolvedValue(termList());
  takeBack.mockResolvedValue({ ok: true, data: undefined });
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

  it.each([
    [false, ["Juntar à revisão em andamento", "Começar do zero"]],
    [true, ["Juntar à revisão em andamento", "Juntar ao perfil atual", "Começar do zero"]],
  ])("com rascunho, juntar à revisão vem primeiro e marcado (perfil: %s)", (hasProfile, names) => {
    setup({ hasDraft: true, hasProfile });
    const radios = screen.getAllByRole<HTMLInputElement>("radio");
    expect(radios.map((radio) => radio.closest("label")!.textContent)).toEqual(names);
    expect(radios[0]).toBeChecked();
    expect(screen.queryByText(/substitui esse rascunho/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continuar a revisão" })).toHaveAttribute(
      "href",
      "/perfil/editar",
    );
  });

  it.each(["Começar do zero", "Juntar ao perfil atual"])(
    'com rascunho, "%s" avisa que ele será substituído',
    async (name) => {
      const { user } = setup({ hasDraft: true, hasProfile: true });
      await user.click(screen.getByRole("radio", { name }));
      expect(screen.getByText(/substitui esse rascunho/)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Continuar a revisão" })).toBeInTheDocument();
    },
  );

  it("juntar à revisão envia sem começar rascunho", async () => {
    const { user } = await review(["qa.pdf"], { hasDraft: true });
    await user.click(sendButton());
    await screen.findByRole("link", { name: "Revisar o perfil" });
    expect(sentNames()).toEqual(["qa.pdf"]);
    expect(start).not.toHaveBeenCalled();
  });

  it.each([
    ["Começar do zero", "EMPTY"],
    ["Juntar ao perfil atual", "PROFILE"],
  ])('com rascunho, "%s" começa outro', async (name, from) => {
    const { user } = setup({ hasDraft: true, hasProfile: true });
    await user.click(screen.getByRole("radio", { name }));
    await user.upload(screen.getByLabelText("CVs em PDF"), pdf("qa.pdf"));
    await user.click(button(/^Ler/));
    await screen.findByRole("textbox", { name: /qa\.pdf/ });
    await user.click(sendButton());
    await waitFor(() => expect(send).toHaveBeenCalled());
    expect(start).toHaveBeenCalledExactlyOnceWith(from, expect.any(AbortSignal));
  });

  it("com perfil, junta ao atual por padrão, e começar do zero vem por último", async () => {
    const { user } = await review(["qa.pdf"], { hasProfile: true });
    await user.click(sendButton());
    await waitFor(() => expect(send).toHaveBeenCalled());
    expect(start).toHaveBeenCalledExactlyOnceWith("PROFILE", expect.any(AbortSignal));
    expect(changed).toHaveBeenCalledOnce();
  });

  it("com perfil, a ordem das opções e a marcada", () => {
    setup({ hasProfile: true });
    const radios = screen.getAllByRole<HTMLInputElement>("radio");
    expect(radios.map((radio) => radio.closest("label")!.textContent)).toEqual([
      "Juntar ao perfil atual",
      "Começar do zero",
    ]);
    expect(radios[0]).toBeChecked();
  });

  it("com perfil, começar do zero se escolhe", async () => {
    const { user } = setup({ hasProfile: true });
    await user.click(screen.getByRole("radio", { name: "Começar do zero" }));
    await user.upload(screen.getByLabelText("CVs em PDF"), pdf("qa.pdf"));
    await user.click(button(/^Ler/));
    await screen.findByRole("textbox", { name: /qa\.pdf/ });
    await user.click(sendButton());
    await waitFor(() => expect(start).toHaveBeenCalledWith("EMPTY", expect.any(AbortSignal)));
  });

  // The page says "there is a profile" for one it could not read: starting from it fails.
  it("um perfil que não dá para ler não vira um começo do zero", async () => {
    start.mockResolvedValue(failure("INTERNAL", "O perfil salvo não segue o formato atual."));
    const { user } = await review(["qa.pdf"], { hasProfile: true });
    await user.click(sendButton());
    expect(await screen.findByText("O perfil salvo não segue o formato atual.")).toBeInTheDocument();
    await user.click(sendButton());
    await waitFor(() => expect(start).toHaveBeenCalledTimes(2));
    expect(start.mock.calls.map(([from]) => from)).toEqual(["PROFILE", "PROFILE"]);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("2. conferir", () => {
  const alsoSent =
    "Para ligar os CVs em inglês, os textos em português que já estão no perfil também vão, sem esses dados.";

  it("começando do zero, não fala de textos do perfil", async () => {
    const { user } = await review(["qa.pdf"], { hasProfile: true });
    await user.click(button("Voltar"));
    await user.click(screen.getByRole("radio", { name: "Começar do zero" }));
    await user.click(button("Continuar"));
    expect(screen.queryByText(alsoSent)).not.toBeInTheDocument();
  });

  it("juntando à revisão, avisa que os textos em português também vão", async () => {
    await review(["qa.pdf"], { hasDraft: true });
    expect(screen.getByText(alsoSent)).toBeInTheDocument();
    expect(sendButton()).toHaveAccessibleDescription(new RegExp("também vão"));
  });

  it("juntando ao perfil, também avisa", async () => {
    const { user } = await review(["qa.pdf"], { hasProfile: true });
    await user.click(button("Voltar"));
    await user.click(screen.getByRole("radio", { name: "Juntar ao perfil atual" }));
    await user.click(button("Continuar"));
    expect(screen.getByText(alsoSent)).toBeInTheDocument();
  });

  it("o termo que só está em um CV vai na lista hidden de todos", async () => {
    read.mockImplementation(async (file) => ({
      ok: true,
      data: { ...cvText(file.name), text: file.name === "qa.pdf" ? "Na Acme" : "At work" },
    }));
    const { user } = await review(["qa.pdf", "en.pdf"]);
    await user.type(screen.getByRole("textbox", { name: "Ocultar também" }), "Acme{Enter}");
    // Listed only where the placeholder is.
    expect(fileRow("qa.pdf")).toHaveTextContent("[OUTRO_1] Acme");
    expect(fileRow("en.pdf")).not.toHaveTextContent("Acme");

    await user.click(sendButton());
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    for (const [body] of send.mock.calls) {
      expect(body.hidden).toContainEqual({ placeholder: "[OUTRO_1]", value: "Acme", kind: "OUTRO" });
    }
  });

  it("a lista e a contagem só têm as marcas que estão no texto", async () => {
    await review();
    expect(screen.getByText("Ocultado (2)")).toBeInTheDocument();
    const user = userEvent.setup();
    await user.clear(textOf("qa.pdf"));
    await user.type(textOf("qa.pdf"), "[[EMAIL_1]");
    expect(screen.getByText("Ocultado (1)")).toBeInTheDocument();
    expect(fileRow("qa.pdf")).not.toHaveTextContent("[NOME_1]");
  });

  it('a leitura que falhou tem "Tentar de novo", sem perder as edições dos outros', async () => {
    let failed = false;
    read.mockImplementation(async (file) => {
      if (file.name === "ruim.pdf" && !failed) {
        failed = true;
        return { ok: false, kind: "offline" };
      }
      return { ok: true, data: cvText(file.name) };
    });
    const { user } = setup();
    await user.upload(screen.getByLabelText("CVs em PDF"), [pdf("ruim.pdf"), pdf("qa.pdf")]);
    await user.click(button(/^Ler/));
    await screen.findByRole("textbox", { name: /qa\.pdf/ });
    await user.type(screen.getByRole("textbox", { name: "Ocultar também" }), "Nimbus{Enter}");
    await user.type(textOf("qa.pdf"), " mais");

    await user.click(within(fileRow("ruim.pdf")).getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(textOf("ruim.pdf")).toBeInTheDocument());
    expect(textOf("qa.pdf").value).toMatch(/ mais$/);
    // What was hidden before is hidden in this one too.
    expect(textOf("ruim.pdf").value).toContain("na [OUTRO_1]");
    expect(screen.getByRole("heading", { name: "ruim.pdf" })).toHaveFocus();
    expect(read).toHaveBeenCalledTimes(3);
  });

  it("enquanto lê de novo, o botão continua com o foco", async () => {
    read.mockResolvedValueOnce({ ok: false, kind: "offline" });
    const { user } = setup();
    await user.upload(screen.getByLabelText("CVs em PDF"), pdf("qa.pdf"));
    await user.click(button(/^Ler/));
    const retry = await screen.findByRole("button", { name: "Tentar de novo" });
    read.mockReturnValueOnce(new Promise(() => {}));
    await user.click(retry);
    expect(retry).toHaveFocus();
    expect(retry).toHaveAttribute("aria-disabled", "true");
    expect(retry).not.toHaveAttribute("disabled");
  });

  it('"Tentar de novo" do Claude fica na tela e com o foco enquanto pergunta', async () => {
    status.mockResolvedValueOnce(disconnected);
    const { user } = setup();
    const retry = await screen.findByRole("button", { name: "Tentar de novo" });

    let answer!: (result: typeof disconnected) => void;
    status.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await user.click(retry);
    expect(screen.getByText("Verificando o Claude…")).toBeInTheDocument();
    expect(retry).toHaveFocus();
    expect(retry).toHaveAttribute("aria-disabled", "true");
    expect(retry).not.toHaveAttribute("disabled");

    await act(async () => answer(disconnected));
    expect(retry).toHaveFocus();
    expect(retry).not.toHaveAttribute("aria-disabled", "true");

    await user.click(retry);
    expect(await screen.findByText("Claude conectado.")).toBeInTheDocument();
    expect(heading("Escolher os CVs")).toHaveFocus();
  });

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
    const message =
      'Não achei "Zeta" em nenhum CV. Se estiver no seu perfil, também não será enviado.';
    expect(screen.getAllByText(message)).toHaveLength(2);
    expect(screen.getByRole("status")).toHaveTextContent(message);
    expect(screen.getByRole("textbox", { name: "Ocultar também" })).toHaveValue("");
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
    expect(queryButton("Tentar de novo")).not.toBeInTheDocument();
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
    expect(changed).not.toHaveBeenCalled();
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
    // Sent again while waiting: the listener is added after the message shows.
    await waitFor(() => {
      act(() => void window.dispatchEvent(new Event("focus")));
      expect(button("Tentar os que faltam")).not.toHaveAttribute("aria-disabled", "true");
    });
  });

  it("outro erro marca o arquivo e segue para o próximo", async () => {
    send.mockResolvedValueOnce(failure("LLM_FAILED", "O Claude demorou demais.", 504));
    const { user } = await review(["a.pdf", "b.pdf"]);
    await user.click(sendButton());

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("1 de 2 prontos. 1 com erro."),
    );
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

    // Before the refreshed page arrives, the screen already knows about the draft.
    expect(screen.getByRole("link", { name: "Continuar a revisão" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Juntar à revisão em andamento" })).toBeChecked();
    rerender(screenWith({ hasProfile: false, hasDraft: true }));
    expect(screen.getByRole("radio", { name: "Juntar à revisão em andamento" })).toBeChecked();

    start.mockClear();
    send.mockClear();
    await user.upload(screen.getByLabelText("CVs em PDF"), pdf("outro.pdf"));
    await user.click(button(/^Ler/));
    await screen.findByRole("textbox", { name: /outro\.pdf/ });
    await user.click(sendButton());
    await waitFor(() => expect(sentNames()).toEqual(["outro.pdf"]));
    expect(start).not.toHaveBeenCalled();
  });

  it("uma escolha que apagou o rascunho não vale para o envio seguinte", async () => {
    const { user } = setup({ hasDraft: true });
    await user.click(screen.getByRole("radio", { name: "Começar do zero" }));
    await user.upload(screen.getByLabelText("CVs em PDF"), pdf("qa.pdf"));
    await user.click(button(/^Ler/));
    await screen.findByRole("textbox", { name: /qa\.pdf/ });
    await user.click(sendButton());
    await user.click(await screen.findByRole("button", { name: "Importar outros PDFs" }));
    expect(screen.getByRole("radio", { name: "Juntar à revisão em andamento" })).toBeChecked();
    expect(start).toHaveBeenCalledOnce();
  });

  it("não mostra os valores ocultos depois do envio", async () => {
    const { user, container } = await review();
    await user.click(sendButton());
    await screen.findByRole("link", { name: "Revisar o perfil" });
    expect(within(container).queryByText(/ana@example\.com/)).not.toBeInTheDocument();
  });
});

const GONE =
  "A revisão em andamento não existe mais: ela foi salva ou descartada. Escolha de novo onde colocar os CVs.";
const noDraft = () => failure("NOT_FOUND", "Nenhum rascunho em andamento.", 404);
const joinOption = () => screen.queryByRole("radio", { name: "Juntar à revisão em andamento" });
const fileNames = () =>
  screen.getAllByRole("heading", { level: 3 }).map((title) => title.textContent);

describe("a revisão salva ou descartada em outra tela", () => {
  it.each([
    [false, "Começar do zero", "EMPTY"],
    [true, "Juntar ao perfil atual", "PROFILE"],
  ])(
    "no primeiro envio, a fila para e a escolha volta (perfil: %s)",
    async (hasProfile, option, from) => {
      send.mockResolvedValueOnce(noDraft());
      const { user } = await review(["a.pdf", "b.pdf"], { hasDraft: true, hasProfile });
      await user.type(textOf("a.pdf"), " mais");
      await user.click(sendButton());

      expect(await screen.findByRole("alert")).toHaveTextContent(GONE);
      expect(screen.getByRole("status")).toHaveTextContent(GONE);
      expect(heading("Escolher os CVs")).toHaveFocus();
      expect(sentNames()).toEqual(["a.pdf"]);
      expect(start).not.toHaveBeenCalled();
      expect(refresh).toHaveBeenCalled();
      // The page still says there is a draft: the newer answer wins.
      expect(joinOption()).not.toBeInTheDocument();
      expect(screen.queryByText(/rascunho em revisão/)).not.toBeInTheDocument();
      if (hasProfile) expect(screen.getByRole("radio", { name: option })).toBeChecked();

      send.mockClear();
      await user.click(button("Continuar"));
      expect(textOf("a.pdf").value).toMatch(/ mais$/);
      await user.click(sendButton());
      await waitFor(() => expect(sentNames()).toEqual(["a.pdf", "b.pdf"]));
      expect(start).toHaveBeenCalledExactlyOnceWith(from, expect.any(AbortSignal));
    },
  );

  it("no meio da fila, só os não enviados ficam na lista", async () => {
    send.mockResolvedValueOnce(done).mockResolvedValueOnce(noDraft());
    const { user } = await review(["a.pdf", "b.pdf", "c.pdf"]);
    await user.type(screen.getByRole("textbox", { name: "Ocultar também" }), "Nimbus{Enter}");
    await user.click(sendButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(GONE);
    expect(heading("Escolher os CVs")).toHaveFocus();
    expect(sentNames()).toEqual(["a.pdf", "b.pdf"]);
    expect(joinOption()).not.toBeInTheDocument();

    send.mockClear();
    await user.click(button("Continuar"));
    expect(screen.queryByText(GONE)).not.toBeInTheDocument();
    expect(fileNames()).toEqual(["b.pdf", "c.pdf"]);
    expect(textOf("b.pdf").value).toContain("[OUTRO_1]");
    await user.click(sendButton());
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("2 de 2 prontos."));
    expect(sentNames()).toEqual(["b.pdf", "c.pdf"]);
    expect(start).toHaveBeenCalledTimes(2);
  });

  it("ao tentar os que faltam, só eles ficam na lista", async () => {
    send
      .mockResolvedValueOnce(done)
      .mockResolvedValueOnce(failure("LLM_LIMIT", "O limite do plano acabou.", 429))
      .mockResolvedValueOnce(noDraft());
    const { user } = await review(["a.pdf", "b.pdf"]);
    await user.click(sendButton());
    await user.click(await screen.findByRole("button", { name: "Tentar os que faltam" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(GONE);
    expect(heading("Escolher os CVs")).toHaveFocus();
    expect(screen.queryByText("O limite do plano acabou.")).not.toBeInTheDocument();
    await user.click(button("Continuar"));
    expect(fileNames()).toEqual(["b.pdf"]);
  });

  it("a página relida durante a conferência não troca a escolha sem avisar", async () => {
    send.mockResolvedValueOnce(noDraft());
    const { user, rerender } = await review(["qa.pdf"], { hasDraft: true });
    rerender(screenWith({ hasProfile: true }));
    await user.click(sendButton());
    expect(await screen.findByRole("alert")).toHaveTextContent(GONE);
    expect(start).not.toHaveBeenCalled();
    expect(screen.getByRole("radio", { name: "Juntar ao perfil atual" })).toBeChecked();
  });

  it("volta a oferecer quando a página disser que há outra", async () => {
    send.mockResolvedValueOnce(noDraft());
    const { user, rerender } = await review(["qa.pdf"], { hasDraft: true });
    await user.click(sendButton());
    await screen.findByRole("alert");

    rerender(screenWith({ hasProfile: true }));
    expect(screen.getByRole("radio", { name: "Juntar ao perfil atual" })).toBeChecked();
    rerender(screenWith({ hasProfile: true, hasDraft: true }));
    expect(joinOption()).toBeChecked();
  });

  it("cada leitura nova da página vale, mesmo com a resposta de antes", async () => {
    const { user, rerender } = await review(["qa.pdf"]);
    await user.click(sendButton());
    await user.click(await screen.findByRole("button", { name: "Importar outros PDFs" }));
    expect(joinOption()).toBeChecked();

    // Saved on another screen: the page reads "no draft" again, as it did at first.
    rerender(screenWith({}));
    expect(joinOption()).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Continuar a revisão" })).not.toBeInTheDocument();
  });

  it("a API fora do ar duas vezes avisa uma vez só", async () => {
    send.mockResolvedValue({ ok: false, kind: "offline" });
    const { user } = await review();
    await user.click(sendButton());
    const retry = await screen.findByRole("button", { name: "Tentar os que faltam" });
    await user.click(retry);
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("0 de 1 prontos."));
    await screen.findByRole("button", { name: "Tentar os que faltam" });
    expect(screen.getAllByText(/A API não está rodando/)).toHaveLength(1);
  });
});

describe("rascunho que não dá para ler", () => {
  it("não oferece juntar a ele, e avisa que será substituído, sem o link", () => {
    setup({ draftUnreadable: true, hasProfile: true });
    expect(joinOption()).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Juntar ao perfil atual" })).toBeChecked();
    expect(screen.getByRole("note")).toHaveTextContent(/substitui esse rascunho/);
    expect(screen.queryByRole("link", { name: "Continuar a revisão" })).not.toBeInTheDocument();
  });

  it("depois de começar outro, o aviso é o de sempre", async () => {
    const { user } = await review(["qa.pdf"], { draftUnreadable: true });
    await user.click(sendButton());
    await user.click(await screen.findByRole("button", { name: "Importar outros PDFs" }));
    expect(joinOption()).toBeChecked();
    expect(screen.getByRole("link", { name: "Continuar a revisão" })).toBeInTheDocument();
  });
});

describe("um rascunho que a tela não tinha visto", () => {
  it("não é substituído: a escolha volta", async () => {
    const { user } = await review(["qa.pdf"], { hasProfile: true });
    current.mockResolvedValue(done);
    await user.click(sendButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("ainda não tinha visto");
    expect(start).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    expect(joinOption()).toBeChecked();
    expect(heading("Escolher os CVs")).toHaveFocus();
    expect(changed).toHaveBeenCalledOnce();
  });

  it("sem saber se há um, nada começa", async () => {
    const { user } = await review();
    current.mockResolvedValue({ ok: false, kind: "offline" });
    await user.click(sendButton());
    expect(await screen.findByText("A API não está rodando.")).toBeInTheDocument();
    expect(start).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
});

describe("tentar ler de novo durante o envio", () => {
  it("fica desativado enquanto o rascunho é preparado", async () => {
    read.mockImplementation(async (file) =>
      file.name === "ruim.pdf" ? { ok: false, kind: "offline" } : { ok: true, data: cvText(file.name) },
    );
    start.mockImplementation((_, signal) => hang(signal));
    const { user } = setup();
    await user.upload(screen.getByLabelText("CVs em PDF"), [pdf("ruim.pdf"), pdf("qa.pdf")]);
    await user.click(button(/^Ler/));
    await screen.findByRole("textbox", { name: /qa\.pdf/ });
    await waitFor(() => expect(sendButton()).not.toHaveAttribute("aria-disabled", "true"));
    await user.click(sendButton());
    expect(button("Tentar de novo")).toHaveAttribute("aria-disabled", "true");
    await user.click(button("Tentar de novo"));
    expect(read).toHaveBeenCalledTimes(2);
  });
});

describe("termos sempre ocultos", () => {
  const summary = (count: number) => screen.getByText(`Termos sempre ocultos (${count})`);
  const remove = (term: string) => button(`Deixar de ocultar ${term}`);
  const listed = (count: number) => screen.findByText(`Termos sempre ocultos (${count})`);
  const LOAD_FAILED = "Não consegui carregar os termos ocultos.";

  it("sem nenhum, não mostra nada", async () => {
    setup();
    await waitFor(() => expect(stored).toHaveBeenCalledExactlyOnceWith(expect.any(AbortSignal)));
    await screen.findByText("Claude conectado.");
    expect(screen.queryByText(/Termos sempre ocultos/)).not.toBeInTheDocument();
  });

  it("mostra a lista fechada, com o que ela significa", async () => {
    stored.mockResolvedValue(termList("Nimbus", "Projeto Boreal"));
    setup();
    await listed(2);
    expect(summary(2).closest("details")).not.toHaveAttribute("open");
    expect(summary(2).closest("details")).toHaveTextContent(
      "Estes termos ficam só no seu PC e não vão ao Claude em nenhuma importação.",
    );
    expect(remove("Projeto Boreal")).toHaveTextContent("Deixar de ocultar");
  });

  it("ao remover, o foco vai ao próximo botão, ao título da lista e ao da etapa", async () => {
    stored.mockResolvedValue(termList("um", "dois", "três"));
    const { user } = setup();
    await user.click(await listed(3));

    await user.click(remove("um"));
    await waitFor(() => expect(remove("dois")).toHaveFocus());
    expect(takeBack).toHaveBeenCalledExactlyOnceWith(1);
    expect(screen.getByRole("status")).toHaveTextContent('"um" deixou de ser ocultado.');

    // The last one of the list: there is no next button.
    await user.click(remove("três"));
    await waitFor(() => expect(summary(1)).toHaveFocus());

    await user.click(remove("dois"));
    await waitFor(() => expect(heading("Escolher os CVs")).toHaveFocus());
    expect(screen.queryByText(/Termos sempre ocultos/)).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent('"dois" deixou de ser ocultado.');
  });

  it("se não der para remover, o termo fica e o motivo aparece", async () => {
    stored.mockResolvedValue(termList("Nimbus"));
    takeBack.mockResolvedValue({ ok: false, kind: "offline" });
    const { user } = setup();
    await user.click(await listed(1));
    await user.click(remove("Nimbus"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      'Não consegui deixar de ocultar "Nimbus". A API não está rodando.',
    );
    expect(remove("Nimbus")).toHaveFocus();
    expect(screen.getByRole("status")).not.toHaveTextContent("deixou de ser ocultado");
  });

  it("um termo retirado aparece no PDF lido depois; os outros seguem ocultos", async () => {
    stored.mockResolvedValue(termList("Nímbus", "Texto"));
    const { user } = await review(["a.pdf"]);
    await user.type(screen.getByRole("textbox", { name: "Ocultar também" }), "nimbus{Enter}");
    await user.type(screen.getByRole("textbox", { name: "Ocultar também" }), "Texto{Enter}");
    await user.click(button("Voltar"));
    await user.click(await listed(2));
    await user.click(remove("Nímbus"));
    await screen.findByText('"Nímbus" deixou de ser ocultado.');

    await user.upload(screen.getByLabelText("CVs em PDF"), pdf("b.pdf"));
    await user.click(button(/^Ler/));
    await waitFor(() => expect(textOf("b.pdf").value).toContain("na Nimbus"));
    expect(textOf("b.pdf").value).not.toContain("Texto de");
  });

  it.each([
    ["offline", { ok: false, kind: "offline" } as const],
    ["erro", failure("INTERNAL", "Erro interno.")],
  ])("se a lista não carregar (%s), a importação segue e dá para tentar de novo", async (_, result) => {
    stored.mockResolvedValueOnce(result);
    const { user } = setup();
    expect(await screen.findByText(LOAD_FAILED)).toBeInTheDocument();
    await user.upload(screen.getByLabelText("CVs em PDF"), pdf("qa.pdf"));
    expect(button(/^Ler/)).toBeEnabled();

    stored.mockResolvedValue(termList("Nimbus"));
    await user.click(button("Tentar de novo"));
    await waitFor(() => expect(summary(1)).toHaveFocus());
    expect(screen.queryByText(LOAD_FAILED)).not.toBeInTheDocument();
  });

  it("lê a lista de novo ao voltar ao passo 1", async () => {
    const { user } = await review(["qa.pdf"]);
    expect(stored).toHaveBeenCalledOnce();
    stored.mockResolvedValue(termList("Nimbus"));
    await user.click(button("Voltar"));
    await listed(1);
    expect(stored).toHaveBeenCalledTimes(2);
  });

  it("uma leitura atrasada não traz de volta o termo retirado", async () => {
    stored.mockResolvedValue(termList("Nimbus", "Boreal"));
    const { user } = await review(["qa.pdf"]);
    let answer!: (result: ReturnType<typeof termList>) => void;
    stored.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await user.click(button("Voltar"));
    await user.click(await listed(2));
    await user.click(remove("Nimbus"));
    await listed(1);
    await act(async () => answer(termList("Nimbus", "Boreal")));
    expect(summary(1)).toBeInTheDocument();
  });
});

describe("o termo retirado sai também dos CVs já lidos", () => {
  const listed = (count: number) => screen.findByText(`Termos sempre ocultos (${count})`);
  const termField = () => screen.getByRole("textbox", { name: "Ocultar também" });
  const hiddenOf = (call: number) => send.mock.calls[call][0].hidden.map((item) => item.value);

  /** As `/cv-import/pdf` answers when `terms` are stored: hidden already. */
  function readWith(text: string, ...hidden: CvText["hidden"]) {
    read.mockImplementation(async (file) => ({
      ok: true,
      data: { ...cvText(file.name), text, hidden: [...cvText(file.name).hidden, ...hidden] },
    }));
  }

  async function takeBack(user: ReturnType<typeof userEvent.setup>, term: string) {
    await user.click(button("Voltar"));
    await user.click(await listed(1));
    await user.click(button(`Deixar de ocultar ${term}`));
    await screen.findByText(`"${term}" deixou de ser ocultado.`);
    await user.click(button("Continuar"));
  }

  const notListed = (term: string) =>
    expect(screen.queryByText(term, { selector: "li *, li" })).not.toBeInTheDocument();

  it("o termo digitado nesta visita volta ao texto e não vai na lista", async () => {
    stored.mockResolvedValue(termList("Nimbus"));
    const { user } = await review(["qa.pdf"]);
    await user.type(termField(), "nimbus{Enter}");
    expect(textOf("qa.pdf").value).toContain("na [OUTRO_1]");
    await user.type(textOf("qa.pdf"), " editado");

    await takeBack(user, "Nimbus");

    expect(textOf("qa.pdf").value).toMatch(/na Nimbus editado$/);
    notListed("Nimbus");
    notListed("nimbus");
    await user.click(sendButton());
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
    expect(send.mock.calls[0][0].text).toContain("na Nimbus editado");
    expect(hiddenOf(0)).toEqual(["Ana Exemplo", "ana@example.com"]);
  });

  it("o termo que veio oculto da leitura também, mesmo com o idioma trocado", async () => {
    stored.mockResolvedValue(termList("Projeto Boreal"));
    readWith("[NOME_1]\nFiz o [OUTRO_1].\nOutra vez o [OUTRO_2]", 
      { placeholder: "[OUTRO_1]", value: "Projeto Boreal", kind: "OUTRO" },
      { placeholder: "[OUTRO_2]", value: "PROJETO\nBOREAL", kind: "OUTRO" },
      { placeholder: "[OUTRO_3]", value: "Zeta", kind: "OUTRO" },
    );
    const { user } = await review(["qa.pdf"]);
    await user.selectOptions(screen.getByRole("combobox"), "en");

    await takeBack(user, "Projeto Boreal");

    expect(textOf("qa.pdf").value).toBe("[NOME_1]\nFiz o Projeto Boreal.\nOutra vez o PROJETO\nBOREAL");
    await user.click(sendButton());
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
    expect(hiddenOf(0)).toEqual(["Ana Exemplo", "ana@example.com", "Zeta"]);
  });

  it("o que há de outro dado dentro do termo continua oculto, o maior primeiro", async () => {
    const term = "Site Ana Exemplo ana@example.com";
    stored.mockResolvedValue(termList(term));
    readWith("Fiz o [OUTRO_1] e o [OUTRO_2]",
      { placeholder: "[NOME_2]", value: "Ana", kind: "NOME" },
      { placeholder: "[OUTRO_1]", value: term, kind: "OUTRO" },
      // As the list may hold it: with the placeholders of what is inside.
      { placeholder: "[OUTRO_2]", value: "Site [NOME_1] [EMAIL_1]", kind: "OUTRO" },
    );
    const { user } = await review(["qa.pdf"]);

    await takeBack(user, term);

    const shown = "Site [NOME_1] [EMAIL_1]";
    expect(textOf("qa.pdf").value).toBe(`Fiz o ${shown} e o ${shown}`);
    await user.click(sendButton());
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
    expect(hiddenOf(0)).toEqual(["Ana Exemplo", "ana@example.com", "Ana"]);
  });

  it("um PDF cuja leitura começou antes da retirada também o mostra", async () => {
    stored.mockResolvedValue(termList("Boreal"));
    let answer!: (result: ApiResult<CvText>) => void;
    read.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { user } = setup();
    await user.upload(screen.getByLabelText("CVs em PDF"), pdf("qa.pdf"));
    await user.click(button(/^Ler/));
    await user.click(button("Voltar"));
    await user.click(await listed(1));
    await user.click(button("Deixar de ocultar Boreal"));
    await screen.findByText('"Boreal" deixou de ser ocultado.');
    await act(async () =>
      answer({
        ok: true,
        data: {
          ...cvText("qa.pdf"),
          text: "Fiz o [OUTRO_1]",
          hidden: [{ placeholder: "[OUTRO_1]", value: "Boreal", kind: "OUTRO" }],
        },
      }),
    );
    await user.click(button("Continuar"));
    expect(textOf("qa.pdf").value).toBe("Fiz o Boreal");
  });
});

describe("avisos da lista de termos", () => {
  const listed = (count: number) => screen.findByText(`Termos sempre ocultos (${count})`);
  const LOAD_FAILED = "Não consegui carregar os termos ocultos.";
  const REMOVE_FAILED = /Não consegui deixar de ocultar/;

  async function failRemoval() {
    stored.mockResolvedValue(termList("Nimbus"));
    takeBack.mockResolvedValue({ ok: false, kind: "offline" });
    const view = await review(["qa.pdf"]);
    await view.user.click(button("Voltar"));
    await view.user.click(await listed(1));
    await view.user.click(button("Deixar de ocultar Nimbus"));
    await screen.findByText(REMOVE_FAILED);
    return view;
  }

  it("o erro da retirada some ao sair do passo 1", async () => {
    const { user } = await failRemoval();
    stored.mockReturnValue(new Promise(() => {}));
    await user.click(button("Continuar"));
    await user.click(button("Voltar"));
    expect(screen.queryByText(REMOVE_FAILED)).not.toBeInTheDocument();
  });

  it("o erro que chega depois de sair do passo 1 não aparece na volta", async () => {
    stored.mockResolvedValue(termList("Nimbus"));
    let answer!: (result: ApiResult<never>) => void;
    takeBack.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { user } = await review(["qa.pdf"]);
    await user.click(button("Voltar"));
    await user.click(await listed(1));
    await user.click(button("Deixar de ocultar Nimbus"));
    await user.click(button("Continuar"));
    await act(async () => answer({ ok: false, kind: "offline" }));
    await user.click(button("Voltar"));
    expect(screen.queryByText(REMOVE_FAILED)).not.toBeInTheDocument();
  });

  it("cada nova falha ao carregar é anunciada, com o botão no lugar e com o foco", async () => {
    stored.mockResolvedValue({ ok: false, kind: "offline" });
    const { user } = setup();
    await screen.findByText(LOAD_FAILED);
    const retry = button("Tentar de novo");
    // The first one is announced by the alert itself.
    expect(screen.getByRole("status")).not.toHaveTextContent(LOAD_FAILED);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      let answer!: (result: ApiResult<never>) => void;
      stored.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
      await user.click(retry);
      // Emptied while asking, so that the same text is announced again.
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
      await act(async () => answer({ ok: false, kind: "offline" }));
      expect(screen.getByRole("status")).toHaveTextContent(LOAD_FAILED);
      expect(button("Tentar de novo")).toBe(retry);
      expect(retry).toHaveFocus();
    }
  });
});
