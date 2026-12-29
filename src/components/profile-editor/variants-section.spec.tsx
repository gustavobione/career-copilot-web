import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { sampleDraft, view } from "@/components/profile-editor/test-data";
import { renderEditor } from "@/components/profile-editor/test-render";
import { VariantsSection } from "@/components/profile-editor/variants-section";

afterEach(cleanup);

const cards = () => [...document.querySelectorAll<HTMLDetailsElement>('details[data-item="variants"]')];
const list = (name: string) => screen.getByRole("list", { name });
const rows = (name: string) => within(list(name)).queryAllByRole("listitem");
const texts = (name: string) => rows(name).map((row) => row.querySelector("[data-text]")!.textContent);
const inCv = "Itens no CV";

/** An English version with nimbus-2 left out. */
function partial() {
  const draft = sampleDraft();
  draft.profile.variants[0].bulletIds = ["nimbus-1", "acme-1", "loja-1"];
  draft.profile.variants[0].skillNames = ["Git"];
  return draft;
}

async function open(initial = view(partial())) {
  const rendered = renderEditor(<VariantsSection />, initial);
  cards()[0].open = true;
  await screen.findByRole("list", { name: inCv });
  const ids = () => rendered.profile().variants[0].bulletIds;
  return { ...rendered, ids };
}

describe("versões de CV", () => {
  it("fechada, não monta as linhas; os campos e as listas ficam na página", async () => {
    renderEditor(<VariantsSection />, view(partial()));
    expect(cards()[0].querySelector("summary")).toHaveTextContent("QA PT1 para conferir");
    expect(screen.queryByRole("button", { name: /Tirar/ })).not.toBeInTheDocument();
    for (const path of ["name", "lang", "headline", "summary", "sourceDocUrl", "bulletIds", "skillNames"]) {
      expect(document.querySelector(`[data-path="variants.0.${path}"]`)).not.toBeNull();
    }
    cards()[0].open = true;
    await screen.findByRole("list", { name: inCv });
    cards()[0].open = false;
    await waitFor(() => expect(screen.queryByRole("button", { name: /Tirar/ })).not.toBeInTheDocument());
  });

  it("edita os campos", async () => {
    const { user, profile } = await open();
    await user.type(screen.getByRole("textbox", { name: "Nome da versão" }), " 2");
    await user.selectOptions(screen.getByRole("combobox", { name: "Idioma do CV" }), "Inglês");
    await user.type(screen.getByRole("textbox", { name: "Título" }), "!");
    await user.type(screen.getByRole("textbox", { name: "Resumo" }), "!");
    await user.type(screen.getByRole("textbox", { name: "Link do documento original (opcional)" }), "https://a.example");
    expect(profile().variants[0]).toMatchObject({
      name: "QA PT 2",
      lang: "en",
      headline: "QA!",
      summary: "Resumo!",
      sourceDocUrl: "https://a.example",
    });
  });

  it("mostra os itens em ordem com a origem, e os de fora por experiência", async () => {
    await open();
    expect(texts(inCv)).toEqual(["Texto nimbus-1", "Texto acme-1", "Texto loja-1"]);
    expect(rows(inCv)[0]).toHaveTextContent("QA, Nimbus");
    expect(rows(inCv)[2]).toHaveTextContent("Loja");
    expect(screen.getByRole("heading", { name: "QA, Nimbus" })).toBeInTheDocument();
    expect(texts("QA, Nimbus")).toEqual(["Texto nimbus-2"]);
    expect(screen.queryByRole("heading", { name: "Dev, Acme" })).not.toBeInTheDocument();
  });

  it("numa versão em inglês mostra o texto em inglês quando há", async () => {
    const draft = partial();
    draft.profile.variants[0].lang = "en";
    draft.profile.experiences[0].bullets[0].translations.en.text = "English nimbus-1";
    const { store } = await open(view(draft));
    expect(texts(inCv).slice(0, 2)).toEqual(["English nimbus-1", "Texto acme-1"]);
    act(() =>
      store.dispatch({ type: "set", path: ["experiences", 1, "bullets", 0, "text"], value: "Outro texto" }),
    );
    expect(texts(inCv)[1]).toBe("Outro texto");
  });

  it("mover muda a ordem no CV, mantém o foco e avisa", async () => {
    const { user, ids } = await open();
    await user.click(within(rows(inCv)[1]).getByRole("button", { name: "Subir item 2" }));
    expect(ids()).toEqual(["acme-1", "nimbus-1", "loja-1"]);
    expect(within(rows(inCv)[0]).getByRole("button", { name: "Descer item 1" })).toHaveFocus();
    expect(screen.getByText("Item movido para a posição 1 de 3.")).toHaveAttribute("role", "status");
    await user.keyboard("{Enter}");
    expect(within(rows(inCv)[1]).getByRole("button", { name: "Descer item 2" })).toHaveFocus();
  });

  it("tirar e colocar, com o foco no próximo ou na lista", async () => {
    const { user, ids } = await open();
    await user.click(within(rows(inCv)[0]).getByRole("button", { name: "Tirar item 1" }));
    expect(ids()).toEqual(["acme-1", "loja-1"]);
    expect(within(rows(inCv)[0]).getByRole("button", { name: "Tirar item 1" })).toHaveFocus();
    await user.click(within(rows("QA, Nimbus")[0]).getByRole("button", { name: "Colocar" }));
    expect(ids()).toEqual(["acme-1", "loja-1", "nimbus-1"]);
    const put = within(rows("QA, Nimbus")[0]).getByRole("button", { name: "Colocar" });
    expect(put).toHaveFocus();
    expect(put).toHaveAccessibleDescription("Texto nimbus-2");
    await user.click(put);
    expect(screen.getByRole("group", { name: "Itens deste CV" })).toHaveFocus();
  });

  it("marca e ordena skills, agrupando por categoria as de fora", async () => {
    const { user, profile } = await open();
    const names = () => profile().variants[0].skillNames;
    expect(screen.getByRole("heading", { name: "Front-end" })).toBeInTheDocument();
    await user.click(within(list("Front-end")).getByRole("button", { name: "Colocar React" }));
    expect(names()).toEqual(["Git", "React"]);
    await user.click(screen.getByRole("button", { name: "Subir React" }));
    expect(names()).toEqual(["React", "Git"]);
    expect(screen.getByText("Skill movida para a posição 1 de 2.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Tirar React" }));
    expect(names()).toEqual(["Git"]);
  });

  it("as pendências das listas, mesmo de uma posição, ficam nelas", async () => {
    renderEditor(
      <VariantsSection />,
      view(partial(), [
        { path: "variants.0.bulletIds.2", message: "Item repetido." },
        { path: "variants.0.skillNames", message: "Marque uma skill." },
      ]),
    );
    expect(screen.getByRole("group", { name: "Itens deste CV" })).toHaveAccessibleDescription("Item repetido.");
    expect(screen.getByRole("group", { name: "Skills deste CV" })).toHaveAccessibleDescription("Marque uma skill.");
    expect(cards()[0].querySelector("summary")).toHaveTextContent("2 pendências");
  });

  it("adiciona com id único e começa aberta; remover pergunta antes", async () => {
    const { user, profile } = renderEditor(<VariantsSection />);
    await user.click(screen.getByRole("button", { name: "Adicionar versão de CV" }));
    expect(profile().variants[1]).toEqual({
      id: "cv-1",
      name: "",
      lang: "",
      headline: "",
      summary: "",
      bulletIds: [],
      skillNames: [],
      sourceDocUrl: "",
    });
    expect(cards()[1].open).toBe(true);
    expect(within(cards()[1]).getByRole("textbox", { name: "Nome da versão" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Remover versão 1" }));
    const dialog = within(screen.getByRole("alertdialog"));
    expect(dialog.getByRole("heading")).toHaveTextContent("Remover a versão de CV QA PT?");
    await user.click(dialog.getByRole("button", { name: "Remover" }));
    expect(profile().variants.map((each) => each.id)).toEqual(["cv-1"]);
  });
});
