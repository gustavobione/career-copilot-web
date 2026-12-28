import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { importProfileAction, type ImportState } from "@/app/perfil/actions";
import { ProfileImportForm } from "@/components/profile-import-form";

vi.mock("@/app/perfil/actions", () => ({ importProfileAction: vi.fn() }));

const action = vi.mocked(importProfileAction);

const invalid: ImportState = {
  status: "error",
  message: "Perfil inválido.",
  issues: [
    { path: "identity.name", message: "Obrigatório." },
    { path: "identity.email", message: "E-mail inválido." },
  ],
};

function textarea() {
  return screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Conteúdo YAML" });
}

function button() {
  return screen.getByRole("button", { name: /^Import/ });
}

function fileInput() {
  return screen.getByLabelText<HTMLInputElement>("Arquivo YAML");
}

async function submit(yaml = "identity: {}") {
  const user = userEvent.setup();
  await user.type(textarea(), yaml.replace(/[{[]/g, "$&$&"));
  await user.click(button());
  return user;
}

afterEach(() => {
  cleanup();
  action.mockReset();
});

describe("ProfileImportForm", () => {
  it("envia só o campo yaml", async () => {
    action.mockResolvedValue({ status: "ok" });
    render(<ProfileImportForm />);
    await submit();
    const formData = action.mock.calls[0][1];
    expect([...formData.entries()]).toEqual([["yaml", "identity: {}"]]);
  });

  it('mostra cada issue como "path — mensagem" e mantém o texto', async () => {
    action.mockResolvedValue(invalid);
    render(<ProfileImportForm />);
    await submit();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Perfil inválido.");
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "identity.name — Obrigatório.",
      "identity.email — E-mail inválido.",
    ]);
    expect(textarea()).toHaveValue("identity: {}");
    expect(button()).toBeEnabled();
  });

  it("depois do sucesso, limpa o texto e avisa", async () => {
    action.mockResolvedValue({ status: "ok" });
    render(<ProfileImportForm />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    await submit();

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Perfil importado."));
    expect(textarea()).toHaveValue("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("depois do sucesso, o foco continua no botão", async () => {
    action.mockResolvedValue({ status: "ok" });
    render(<ProfileImportForm />);
    const user = await submit();

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Perfil importado."));
    // A browser drops the focus of a natively disabled button; jsdom does not.
    expect(button()).not.toHaveAttribute("disabled");
    expect(button()).toHaveAttribute("aria-disabled", "true");
    expect(button()).toHaveFocus();
    await user.click(button());
    expect(action).toHaveBeenCalledOnce();
  });

  it("API fora do ar → diz como ligá-la e mantém o texto", async () => {
    action.mockResolvedValue({ status: "offline" });
    render(<ProfileImportForm />);
    await submit();

    expect(await screen.findByRole("alert")).toHaveTextContent("A API não está rodando.");
    expect(textarea()).toHaveValue("identity: {}");
  });

  it("mostra aviso de substituição só quando há o que substituir", () => {
    const { rerender } = render(<ProfileImportForm />);
    expect(screen.queryByText("Importar substitui o perfil atual.")).not.toBeInTheDocument();

    rerender(<ProfileImportForm replaces />);
    expect(screen.getByText("Importar substitui o perfil atual.")).toBeInTheDocument();
    expect(button()).toHaveAccessibleDescription("Importar substitui o perfil atual.");
  });

  it("não envia texto vazio", async () => {
    render(<ProfileImportForm />);
    expect(button()).toBeDisabled();
    await userEvent.type(textarea(), "  {Enter} ");
    expect(button()).toBeDisabled();
  });

  it("botão fica desabilitado enquanto envia", async () => {
    let finish!: (state: ImportState) => void;
    action.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(<ProfileImportForm />);
    const user = await submit();

    expect(button()).toHaveTextContent("Importando…");
    expect(button()).toHaveAttribute("aria-disabled", "true");
    expect(textarea()).toHaveAttribute("readonly");
    expect(fileInput()).toBeDisabled();
    await user.click(button());
    expect(action).toHaveBeenCalledOnce();

    finish(invalid);
    await screen.findByRole("alert");
    expect(button()).toHaveTextContent("Importar");
    expect(button()).toBeEnabled();
    expect(button()).not.toHaveAttribute("aria-disabled", "true");
    expect(button()).toHaveFocus();
  });

  it("escolher um arquivo preenche o texto, inclusive o mesmo arquivo de novo", async () => {
    const user = userEvent.setup();
    const file = new File(["identity:\n  name: Ana Exemplo\n"], "profile.yaml");
    render(<ProfileImportForm />);
    expect(fileInput()).toHaveAttribute("accept", ".yaml,.yml");

    await user.upload(fileInput(), file);
    await waitFor(() => expect(textarea()).toHaveValue("identity:\n  name: Ana Exemplo\n"));

    await user.clear(textarea());
    await user.upload(fileInput(), file);
    await waitFor(() => expect(textarea()).toHaveValue("identity:\n  name: Ana Exemplo\n"));
  });

  it.each([
    ["ilegível", "Não foi possível ler o arquivo."],
    ["grande", "O arquivo tem mais de 1 MB e não pode ser importado."],
  ])("arquivo %s → avisa e mantém o texto, até escolher um arquivo bom", async (kind, message) => {
    const user = userEvent.setup();
    const bad = new File([kind === "grande" ? "a".repeat(1_000_001) : "a"], "bad.yaml");
    if (kind === "ilegível") {
      vi.spyOn(bad, "text").mockRejectedValue(new DOMException("", "NotReadableError"));
    }
    render(<ProfileImportForm />);
    await user.type(textarea(), "identity: x");

    await user.upload(fileInput(), bad);
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(fileInput()).toHaveAccessibleDescription(message);
    expect(textarea()).toHaveValue("identity: x");

    await user.upload(fileInput(), new File(["name: Ana Exemplo"], "good.yaml"));
    await waitFor(() => expect(textarea()).toHaveValue("name: Ana Exemplo"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("importar o texto que já estava tira o aviso do arquivo", async () => {
    action.mockResolvedValue({ status: "ok" });
    const user = userEvent.setup();
    render(<ProfileImportForm />);
    await user.type(textarea(), "identity: x");
    await user.upload(fileInput(), new File(["a".repeat(1_000_001)], "big.yaml"));
    await screen.findByRole("alert");

    await user.click(button());
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Perfil importado."));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
