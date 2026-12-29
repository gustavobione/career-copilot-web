import { act, cleanup, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SkillsSection } from "@/components/profile-editor/skills-section";
import { sampleDraft, view } from "@/components/profile-editor/test-data";
import { renderEditor } from "@/components/profile-editor/test-render";

afterEach(cleanup);

const row = (name: string) => within(screen.getByRole("listitem", { name }));
const nameBox = (name: string) => row(name).getByRole("textbox", { name: "Skill" });
const level = (name: string) => row(name).getByRole("combobox", { name: "Nível" });
const filter = () => screen.getByRole("checkbox", { name: "Só sem nível" });
const visible = () =>
  [...document.querySelectorAll<HTMLElement>('[data-item="skills"]')]
    .filter((item) => !item.hidden)
    .map((item) => item.getAttribute("aria-label"));

/** Git with no level yet. */
function unrated() {
  const draft = sampleDraft();
  draft.profile.skills[1].level = "";
  return draft;
}
const pendingLevel = { path: "skills.1.level", message: "Escolha uma opção." };

describe("lista de skills", () => {
  it("escolher o nível salva e tira a pendência; antes disso fica vazio", async () => {
    const { user, store, profile } = renderEditor(<SkillsSection />, view(unrated(), [pendingLevel]));
    expect(level("Git")).toHaveValue("");
    expect(level("Git")).toHaveAccessibleDescription("Escolha uma opção.");
    await user.selectOptions(level("Git"), "Avançado");
    expect(profile().skills[1].level).toBe("AVANCADO");
    expect(store.get().issues).toEqual([]);
    expect(level("Git")).not.toHaveAttribute("aria-invalid");
  });

  it("o nome só muda ao sair do campo ou com Enter, levando itens e versões", async () => {
    const { user, profile } = renderEditor(<SkillsSection />);
    const element = screen.getByRole("listitem", { name: "Git" });
    await user.clear(nameBox("Git"));
    await user.type(nameBox("Git"), "Reac");
    expect(profile().skills[1].name).toBe("Git");
    // Half typed, it is the name of no other skill; finished, it is this one's own.
    await user.type(within(element).getByRole("textbox", { name: "Skill" }), "tive{Enter}");
    expect(profile().skills[1].name).toBe("Reactive");
    expect(profile().experiences[0].bullets[1].skills).toEqual(["Reactive"]);
    expect(profile().variants[0].skillNames).toEqual(["React", "Reactive"]);
    // The same row, with the focus where it was.
    expect(screen.getByRole("listitem", { name: "Reactive" })).toBe(element);
    expect(nameBox("Reactive")).toHaveFocus();

    await user.type(nameBox("Reactive"), "2");
    await user.tab();
    expect(profile().skills[1].name).toBe("Reactive2");
    expect(screen.getByRole("listitem", { name: "Reactive2" })).toBe(element);
    expect(within(element).getByRole("combobox", { name: "Categoria" })).toHaveFocus();
  });

  it.each([
    ["em branco", "", "Preencha o nome. Continua “Git”."],
    ["repetido", "react", "Já existe uma skill com esse nome. Continua “Git”."],
  ])("um nome %s diz por quê e mantém o antigo", async (_, typed, reason) => {
    const { user, profile } = renderEditor(<SkillsSection />);
    await user.clear(nameBox("Git"));
    if (typed) await user.type(nameBox("Git"), typed);
    await user.tab();
    expect(profile().skills[1].name).toBe("Git");
    expect(nameBox("Git")).toHaveValue("Git");
    expect(nameBox("Git")).toHaveAccessibleDescription(reason);
    await user.type(nameBox("Git"), "x");
    expect(nameBox("Git")).not.toHaveAccessibleDescription();
  });

  it("um nome ainda não aplicado não se perde quando os campos travam ou o rascunho volta", async () => {
    const { user, store, profile } = renderEditor(<SkillsSection />);
    await user.type(nameBox("Git"), "Hub");
    act(() => store.load(view()));
    expect(nameBox("Git")).toHaveValue("GitHub");

    act(() => store.patch({ phase: "conflict" }));
    await user.tab();
    expect(profile().skills[1].name).toBe("Git");
    expect(nameBox("Git")).toHaveValue("GitHub");
    act(() => store.patch({ phase: "ready" }));
    expect(nameBox("Git")).toHaveAccessibleDescription("Nome ainda não aplicado: entre no campo e saia dele.");
    await user.click(nameBox("Git"));
    await user.tab();
    expect(profile().skills[1].name).toBe("GitHub");
  });

  it('"Mais" guarda os apelidos e o nome em inglês, e abre quando há o que ver', async () => {
    const draft = sampleDraft();
    draft.notes = [{ id: "n", list: "skills", itemId: "Git", field: "translations.en.name", message: "Outra tradução." }];
    const { user, profile } = renderEditor(<SkillsSection />, view(draft));
    const more = (name: string) => screen.getByRole("listitem", { name }).querySelector("details")!;
    expect(more("React").open).toBe(false);
    expect(more("Git").open).toBe(true);
    expect(more("React").querySelector("summary")).toHaveTextContent("Mais");
    await user.type(row("React").getByRole("textbox", { name: "Apelidos" }), "ReactJS{Enter}");
    await user.type(row("React").getByRole("textbox", { name: "Skill: Em inglês" }), "React lib");
    expect(profile().skills[0]).toMatchObject({ aliases: ["ReactJS"], translations: { en: { name: "React lib" } } });
  });

  it("adiciona uma skill com nome novo, sem nível, e diz que ela não entra em CV sozinha", async () => {
    const { user, profile } = renderEditor(<SkillsSection />);
    const box = screen.getByRole("textbox", { name: "Nova skill" });
    await user.type(box, "git{Enter}");
    expect(profile().skills).toHaveLength(2);
    expect(box).toHaveAccessibleDescription("Já existe uma skill com esse nome.");
    await user.clear(box);
    await user.type(box, "  Docker  {Enter}");
    expect(profile().skills[2]).toEqual({
      name: "Docker",
      translations: { en: { name: "" } },
      category: "",
      level: "",
      aliases: [],
    });
    expect(profile().variants[0].skillNames).not.toContain("Docker");
    expect(screen.getByText("Uma skill nova não entra em nenhum CV sozinha: coloque em Versões de CV.")).toBeInTheDocument();
  });

  it("diz onde a skill é usada e remove na hora, tirando dos itens e das versões", async () => {
    const draft = sampleDraft();
    draft.profile.skills.push({ ...draft.profile.skills[0], name: "Figma" });
    const { user, profile } = renderEditor(<SkillsSection />, view(draft));
    expect(row("React").getByText("Usada em 2 itens e 1 CV.")).toBeInTheDocument();
    expect(row("Figma").queryByText(/Usada/)).not.toBeInTheDocument();
    const remove = row("React").getByRole("button", { name: "Remover React" });
    expect(remove).toHaveAccessibleDescription("Usada em 2 itens e 1 CV.");
    await user.click(remove);
    expect(profile().skills.map((each) => each.name)).toEqual(["Git", "Figma"]);
    expect(profile().experiences[0].bullets[0].skills).toEqual([]);
    expect(profile().variants[0].skillNames).toEqual(["Git"]);
    expect(nameBox("Git")).toHaveFocus();
  });

  it('"Só sem nível" mantém a linha recém-escolhida até o filtro mudar', async () => {
    const { user } = renderEditor(<SkillsSection />, view(unrated()));
    await user.click(filter());
    expect(visible()).toEqual(["Git"]);
    await user.selectOptions(level("Git"), "Básico");
    expect(visible()).toEqual(["Git"]);
    await user.click(filter());
    expect(visible()).toEqual(["React", "Git"]);
    await user.click(filter());
    expect(visible()).toEqual([]);
    expect(screen.getByText("Todas as skills têm nível.")).toBeInTheDocument();
  });

  it("com o filtro, o foco depois de remover pula o que está escondido", async () => {
    const draft = unrated();
    draft.profile.skills.push({ ...draft.profile.skills[0], name: "Figma" });
    const { user } = renderEditor(<SkillsSection />, view(draft));
    await user.click(filter());
    await user.click(row("Git").getByRole("button", { name: "Remover Git" }));
    expect(screen.getByRole("button", { name: "Adicionar skill" })).toHaveFocus();
  });
});
