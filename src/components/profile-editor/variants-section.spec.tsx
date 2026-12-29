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
/** The items of the version, in all their groups. */
const inCv = () => screen.getByRole("group", { name: "Itens no CV" });
const cvTexts = () => [...inCv().querySelectorAll("[data-text]")].map((text) => text.textContent);
const cvGroups = () => within(inCv()).queryAllByRole("heading", { level: 5 }).map((heading) => heading.textContent);
/** The items of one experience or project in the version. */
const group = (name: string) => rows(`No CV ${name}`);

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
  await screen.findByRole("group", { name: "Itens no CV" });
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
    await screen.findByRole("group", { name: "Itens no CV" });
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

  it("mostra os itens agrupados como no PDF, e os de fora na mesma ordem", async () => {
    await open();
    expect(cvGroups()).toEqual(["QA, Nimbus", "Dev, Acme", "Loja"]);
    expect(cvTexts()).toEqual(["Texto nimbus-1", "Texto acme-1", "Texto loja-1"]);
    // The name is the heading, not said again in each row.
    expect(group("QA, Nimbus")[0]).not.toHaveTextContent("Nimbus,");
    expect(group("QA, Nimbus")[0]).not.toHaveTextContent("QA, Nimbus");
    expect(texts("QA, Nimbus")).toEqual(["Texto nimbus-2"]);
    expect(screen.queryByRole("list", { name: "Dev, Acme" })).not.toBeInTheDocument();
  });

  it("numa versão em inglês mostra o texto em inglês quando há", async () => {
    const draft = partial();
    draft.profile.variants[0].lang = "en";
    draft.profile.experiences[0].bullets[0].translations.en.text = "English nimbus-1";
    const { store } = await open(view(draft));
    expect(cvTexts().slice(0, 2)).toEqual(["English nimbus-1", "Texto acme-1"]);
    act(() =>
      store.dispatch({ type: "set", path: ["experiences", 1, "bullets", 0, "text"], value: "Outro texto" }),
    );
    expect(cvTexts()[1]).toBe("Outro texto");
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

/** Two experiences with their items interleaved, and a project before both. */
function interleaved() {
  const draft = sampleDraft();
  const [nimbus, acme] = draft.profile.experiences;
  acme.bullets.push({ ...acme.bullets[0], id: "acme-2", text: "Texto acme-2" });
  draft.profile.variants[0].bulletIds = ["loja-1", "acme-1", "nimbus-1", "acme-2", "nimbus-2"];
  // Older than the other one and first in the profile: the start decides.
  draft.profile.experiences = [acme, nimbus];
  return draft;
}

describe("itens no CV, agrupados como no PDF", () => {
  const button = (name: string, row: number, label: string) =>
    within(group(name)[row]).getByRole("button", { name: label });
  const said = () => screen.getByText(/movido para a posição/);

  it("ordena as experiências pela data de início, a mais recente primeiro, e os projetos depois", async () => {
    const { store, ids } = await open(view(interleaved()));
    expect(cvGroups()).toEqual(["QA, Nimbus", "Dev, Acme", "Loja"]);
    expect(cvTexts()).toEqual(["nimbus-1", "nimbus-2", "acme-1", "acme-2", "loja-1"].map((id) => `Texto ${id}`));
    // Only what is shown: the version keeps its own list.
    expect(ids()).toEqual(["loja-1", "acme-1", "nimbus-1", "acme-2", "nimbus-2"]);
    // The same start: the order of the profile, where Acme comes first.
    act(() => store.dispatch({ type: "set", path: ["experiences", 1, "start"], value: "2022-01" }));
    expect(cvGroups()).toEqual(["Dev, Acme", "QA, Nimbus", "Loja"]);
  });

  it("sobe e desce só dentro do grupo, passando por cima dos itens de outro", async () => {
    const { user, ids } = await open(view(interleaved()));
    expect(button("QA, Nimbus", 0, "Subir item 1")).toBeDisabled();
    expect(button("QA, Nimbus", 1, "Descer item 2")).toBeDisabled();
    expect(button("Dev, Acme", 0, "Subir item 1")).toBeDisabled();
    expect(button("Loja", 0, "Descer item 1")).toBeDisabled();

    await user.click(button("QA, Nimbus", 1, "Subir item 2"));
    expect(ids()).toEqual(["loja-1", "acme-1", "nimbus-2", "acme-2", "nimbus-1"]);
    expect(texts("No CV QA, Nimbus")).toEqual(["Texto nimbus-2", "Texto nimbus-1"]);
    expect(texts("No CV Dev, Acme")).toEqual(["Texto acme-1", "Texto acme-2"]);
    expect(said()).toHaveTextContent("Item movido para a posição 1 de 2.");
    expect(button("QA, Nimbus", 0, "Descer item 1")).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(button("QA, Nimbus", 1, "Subir item 2")).toHaveFocus();

    await user.click(button("Dev, Acme", 0, "Descer item 1"));
    expect(ids()).toEqual(["loja-1", "acme-2", "nimbus-1", "acme-1", "nimbus-2"]);
    expect(said()).toHaveTextContent("Item movido para a posição 2 de 2.");
    expect(button("Dev, Acme", 1, "Subir item 2")).toHaveFocus();
  });

  it("um id que não existe mais fica num último grupo, só com Tirar", async () => {
    const draft = interleaved();
    draft.profile.variants[0].bulletIds.unshift("apagado");
    const { user, ids } = await open(view(draft));
    expect(cvGroups()).toEqual(["QA, Nimbus", "Dev, Acme", "Loja", "Itens que não existem mais"]);
    const [gone] = group("Itens que não existem mais");
    expect(within(gone).getAllByRole("button").map((each) => each.textContent)).toEqual(["Tirar"]);
    await user.click(within(gone).getByRole("button", { name: "Tirar item 1" }));
    expect(ids()).not.toContain("apagado");
    expect(cvGroups()).not.toContain("Itens que não existem mais");
  });

  it("depois de Tirar, o foco vai ao próximo da tela, mesmo em outro grupo", async () => {
    const { user } = await open(view(interleaved()));
    await user.click(button("QA, Nimbus", 1, "Tirar item 2"));
    expect(button("Dev, Acme", 0, "Tirar item 1")).toHaveFocus();
    // The last of its group: the group goes away.
    await user.click(button("Dev, Acme", 0, "Tirar item 1"));
    await user.click(button("Dev, Acme", 0, "Tirar item 1"));
    expect(cvGroups()).toEqual(["QA, Nimbus", "Loja"]);
    expect(button("Loja", 0, "Tirar item 1")).toHaveFocus();
    await user.click(button("Loja", 0, "Tirar item 1"));
    expect(screen.getByRole("group", { name: "Itens deste CV" })).toHaveFocus();
  });

  it("Colocar põe no fim do grupo, com o foco no próximo de fora", async () => {
    const draft = interleaved();
    draft.profile.variants[0].bulletIds = ["acme-1", "loja-1"];
    const { user, ids } = await open(view(draft));
    expect(texts("QA, Nimbus")).toEqual(["Texto nimbus-1", "Texto nimbus-2"]);
    await user.click(within(rows("QA, Nimbus")[1]).getByRole("button", { name: "Colocar" }));
    // The next one outside is of another group.
    expect(within(rows("Dev, Acme")[0]).getByRole("button", { name: "Colocar" })).toHaveFocus();
    await user.click(within(rows("QA, Nimbus")[0]).getByRole("button", { name: "Colocar" }));
    expect(ids()).toEqual(["acme-1", "loja-1", "nimbus-2", "nimbus-1"]);
    expect(texts("No CV QA, Nimbus")).toEqual(["Texto nimbus-2", "Texto nimbus-1"]);
    expect(cvGroups()).toEqual(["QA, Nimbus", "Dev, Acme", "Loja"]);
  });
});

describe("item sem texto em inglês", () => {
  const marked = () => screen.queryAllByText("Sem texto em inglês").map((mark) => mark.parentElement!.querySelector("[data-text]")!.textContent);

  it("numa versão em inglês é marcado, dentro e fora dela", async () => {
    const draft = partial();
    draft.profile.variants[0].lang = "en";
    draft.profile.experiences[0].bullets[0].translations.en.text = "First item";
    draft.profile.variants[0].bulletIds.push("apagado");
    await open(view(draft));
    // Not nimbus-1, which has it, nor the one that is gone.
    expect(marked().sort()).toEqual(["Texto acme-1", "Texto loja-1", "Texto nimbus-2"]);
  });

  it("numa versão em português não há marca", async () => {
    await open();
    expect(marked()).toEqual([]);
  });
});
