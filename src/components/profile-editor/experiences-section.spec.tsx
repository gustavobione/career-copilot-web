import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ExperiencesSection } from "@/components/profile-editor/experiences-section";
import { sampleDraft, view } from "@/components/profile-editor/test-data";
import { renderEditor } from "@/components/profile-editor/test-render";

afterEach(cleanup);

const cards = () => [...document.querySelectorAll<HTMLDetailsElement>('details[data-item="experiences"]')];
const card = (index: number) => within(cards()[index]);
const items = (index: number) => [
  ...cards()[index].querySelectorAll<HTMLElement>(`[data-item="experiences.${index}.bullets"]`),
];
const item = (experience: number, index: number) => within(items(experience)[index]);
const summary = (index: number) => cards()[index].querySelector("summary")!;
const button = (name: string) => screen.getByRole("button", { name });
const dialog = () => within(screen.getByRole("alertdialog"));

describe("cartões de experiência", () => {
  it("começam fechados e o título diz o que falta", () => {
    renderEditor(
      <ExperiencesSection />,
      view(sampleDraft(), [
        { path: "experiences.0.company", message: "Preencha este campo." },
        { path: "experiences.0.bullets.0.translations.en.text", message: "Falta o texto em inglês." },
        { path: "experiences.1.role", message: "Preencha este campo." },
      ]),
    );
    expect(cards().map((each) => each.open)).toEqual([false, false]);
    expect(summary(0)).toHaveTextContent("QA, Nimbus");
    expect(summary(0)).toHaveTextContent("2 pendências");
    // nimbus company and nimbus-1 text.
    expect(summary(0)).toHaveTextContent("2 para conferir");
    expect(summary(1)).toHaveTextContent("1 pendência");
    expect(summary(1)).not.toHaveTextContent("para conferir");
    expect(summary(0).querySelector("button, input")).toBeNull();
  });

  it("editar um item salva o texto, sem perder o resto", async () => {
    const { user, profile } = renderEditor(<ExperiencesSection />);
    const text = item(0, 0).getByRole("textbox", { name: "Texto" });
    await user.clear(text);
    await user.type(text, "Criei os testes");
    expect(profile().experiences[0].bullets[0]).toMatchObject({ id: "nimbus-1", text: "Criei os testes" });
  });

  it("um item novo tem id único, abre com o foco no texto e não entra em versão nenhuma", async () => {
    const draft = sampleDraft();
    draft.profile.experiences[1].bullets[0].id = "nimbus-3";
    const { user, profile } = renderEditor(<ExperiencesSection />, view(draft));
    await user.click(card(0).getByRole("button", { name: "Adicionar item" }));
    const added = profile().experiences[0].bullets[2];
    expect(added.id).toMatch(/^[a-z0-9-]+$/);
    expect(added.id).toBe("nimbus-4");
    expect(added).toMatchObject({ text: "", skills: [], translations: { en: { text: "" } } });
    expect(profile().variants[0].bulletIds).not.toContain(added.id);
    expect(item(0, 2).getByRole("textbox", { name: "Texto" })).toHaveFocus();
    expect(card(0).getByText("Um item novo não entra em nenhum CV sozinho: coloque e ordene em Versões de CV.")).toBeInTheDocument();
  });

  it("uma experiência nova começa aberta, com o foco no primeiro campo", async () => {
    const { user, profile } = renderEditor(<ExperiencesSection />);
    await user.click(button("Adicionar experiência"));
    expect(profile().experiences[2]).toMatchObject({ id: "experiencia-1", company: "", end: "", bullets: [] });
    expect(cards()[2].open).toBe(true);
    expect(card(2).getByRole("textbox", { name: "Cargo" })).toHaveFocus();
  });

  it("remover um item o tira das versões, sem perguntar, e o foco vai ao próximo", async () => {
    const { user, profile } = renderEditor(<ExperiencesSection />);
    await user.click(item(0, 0).getByRole("button", { name: "Remover item 1" }));
    expect(profile().variants[0].bulletIds).toEqual(["acme-1", "loja-1", "nimbus-2"]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(item(0, 0).getByRole("textbox", { name: "Texto" })).toHaveFocus();
  });

  it("sobe e desce itens, com o foco no item movido e o aviso da posição", async () => {
    const { user, profile } = renderEditor(<ExperiencesSection />);
    const ids = () => profile().experiences[0].bullets.map((bullet) => bullet.id);
    expect(item(0, 0).getByRole("button", { name: "Subir item 1" })).toBeDisabled();
    await user.click(item(0, 0).getByRole("button", { name: "Descer item 1" }));
    expect(ids()).toEqual(["nimbus-2", "nimbus-1"]);
    // At the end of the list: the other button.
    expect(item(0, 1).getByRole("button", { name: "Subir item 2" })).toHaveFocus();
    expect(screen.getByText("Item movido para a posição 2 de 2.")).toHaveAttribute("role", "status");
    await user.keyboard("{Enter}");
    expect(ids()).toEqual(["nimbus-1", "nimbus-2"]);
    expect(item(0, 0).getByRole("button", { name: "Descer item 1" })).toHaveFocus();
  });

  it("liga e desliga skills do item", async () => {
    const { user, profile } = renderEditor(<ExperiencesSection />);
    const skills = () => profile().experiences[0].bullets[0].skills;
    const select = item(0, 0).getByRole("combobox", { name: "Skills ligadas" });
    expect(within(select).queryByRole("option", { name: "React" })).not.toBeInTheDocument();
    await user.selectOptions(select, "Git");
    await user.click(item(0, 0).getByRole("button", { name: "Ligar" }));
    expect(skills()).toEqual(["React", "Git"]);
    await user.click(item(0, 0).getByRole("button", { name: "Desligar React" }));
    expect(skills()).toEqual(["Git"]);
    expect(item(0, 0).getByRole("button", { name: "Desligar Git" })).toHaveFocus();
  });

  it('o bloco "Inglês" abre quando ganha pendência ou nota, e não fecha sozinho', () => {
    const draft = sampleDraft();
    draft.notes.push({ id: "note-9", list: "experiences", itemId: "acme", field: "translations.en.role", message: "Outra tradução." });
    const { store } = renderEditor(<ExperiencesSection />, view(draft));
    const english = (root: HTMLElement) =>
      [...root.querySelectorAll("details")].filter((each) => each.querySelector("summary")!.textContent === "Inglês");
    expect(english(items(0)[0])[0].open).toBe(false);
    // The experience's own block, and not the block of its item.
    expect(english(cards()[1]).map((each) => each.open)).toEqual([true, false]);

    const issue = { path: "experiences.0.bullets.0.translations.en.text", message: "Falta o texto em inglês." };
    act(() => store.patch({ issues: [issue] }));
    expect(english(items(0)[0])[0].open).toBe(true);
    act(() => store.patch({ issues: [] }));
    expect(english(items(0)[0])[0].open).toBe(true);
  });

  it("remover uma experiência com conteúdo pergunta antes", async () => {
    const { user, profile } = renderEditor(<ExperiencesSection />);
    const remove = card(0).getByRole("button", { name: "Remover experiência 1" });
    await user.click(remove);
    expect(dialog().getByRole("heading")).toHaveTextContent("Remover a experiência QA, Nimbus?");
    expect(dialog().getByText("Os itens dela saem também dos CVs.")).toBeInTheDocument();
    await user.click(dialog().getByRole("button", { name: "Cancelar" }));
    expect(profile().experiences).toHaveLength(2);
    expect(remove).toHaveFocus();

    await user.click(remove);
    await user.click(dialog().getByRole("button", { name: "Remover" }));
    expect(profile().experiences.map((each) => each.id)).toEqual(["acme"]);
    expect(profile().variants[0].bulletIds).toEqual(["acme-1", "loja-1"]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(summary(0)).toHaveFocus();
  });

  it("uma experiência vazia sai sem pergunta", async () => {
    const { user, profile } = renderEditor(<ExperiencesSection />);
    await user.click(button("Adicionar experiência"));
    await user.click(button("Remover experiência 3"));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(profile().experiences).toHaveLength(2);
    expect(button("Adicionar experiência")).toHaveFocus();
  });

  it("outro rascunho mantém abertos os cartões que continuam e fecha a pergunta sobre o que sumiu", async () => {
    const { user, store } = renderEditor(<ExperiencesSection />);
    cards()[1].open = true;
    await user.click(card(0).getByRole("button", { name: "Remover experiência 1" }));
    const draft = sampleDraft();
    draft.profile.experiences.shift();
    act(() => store.load(view(draft)));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(cards()).toHaveLength(1);
    expect(cards()[0].open).toBe(true);
  });

  it("a lista de itens vazia mostra a pendência no botão de adicionar", () => {
    const draft = sampleDraft();
    draft.profile.experiences[0].bullets = [];
    renderEditor(<ExperiencesSection />, view(draft, [{ path: "experiences.0.bullets", message: "Adicione um item." }]));
    const add = card(0).getByRole("button", { name: "Adicionar item" });
    expect(add).toHaveAttribute("data-path", "experiences.0.bullets");
    expect(add).toHaveAccessibleDescription("Adicione um item.");
  });

  it("a pendência de um item fica no texto dele, não na lista", () => {
    renderEditor(
      <ExperiencesSection />,
      view(sampleDraft(), [{ path: "experiences.0.bullets.1.text", message: "Preencha este campo." }]),
    );
    expect(item(0, 1).getByRole("textbox", { name: "Texto" })).toHaveAccessibleDescription("Preencha este campo.");
    expect(card(0).getByRole("button", { name: "Adicionar item" })).not.toHaveAttribute("aria-invalid");
  });
});

describe("espaço dos blocos abertos", () => {
  it("o conteúdo fica afastado do título como o das seções", () => {
    renderEditor(<ExperiencesSection />);
    for (const summary of document.querySelectorAll("details > summary")) {
      expect(summary.nextElementSibling).toHaveClass("pt-4");
    }
  });
});

describe("pergunta antes de remover", () => {
  it.each(["conflict", "gone"] as const)("fecha sozinha quando o rascunho deixa de aceitar mudanças (%s)", async (phase) => {
    const { user, store, profile } = renderEditor(<ExperiencesSection />);
    summary(0).click();
    await user.click(button("Remover experiência 1"));
    expect(dialog().getByRole("button", { name: "Remover" })).toBeInTheDocument();
    act(() => store.patch({ phase }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(profile().experiences).toHaveLength(2);
  });
});
