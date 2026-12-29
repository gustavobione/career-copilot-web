// Ids and names repeat between lists: a note belongs to the list it says.
import { cleanup, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { draftReducer } from "@/components/profile-editor/draft-state";
import { EducationSection } from "@/components/profile-editor/education-section";
import { ExperiencesSection } from "@/components/profile-editor/experiences-section";
import { countNotes } from "@/components/profile-editor/notes";
import { sampleDraft, view } from "@/components/profile-editor/test-data";
import { renderEditor } from "@/components/profile-editor/test-render";
import type { ProfileDraft } from "@/lib/api/browser";

afterEach(cleanup);

type Note = ProfileDraft["notes"][number];

const note = (list: Note["list"], itemId: string, field: string): Note => ({
  id: `${list} ${field}`,
  list,
  itemId,
  field,
  message: `Confira ${list} ${field}.`,
});
const left = (draft: ProfileDraft) => draft.notes.map((each) => each.id);

/** An internship and a degree at the same place take the same id. */
function sameId() {
  const draft = sampleDraft();
  draft.profile.experiences[0].id = "universidade";
  draft.profile.education[0].id = "universidade";
  draft.notes = [note("experiences", "universidade", "end"), note("education", "universidade", "end")];
  return draft;
}

describe("uma experiência e uma formação com o mesmo id", () => {
  const card = (list: string) => document.querySelector<HTMLDetailsElement>(`details[data-item="${list}"]`)!;

  it("cada uma mostra e conta só a sua nota, e Está certo tira só a dela", async () => {
    const { user, profile, store } = renderEditor(
      <>
        <ExperiencesSection />
        <EducationSection />
      </>,
      view(sameId()),
    );
    expect(card("experiences").querySelector("summary")).toHaveTextContent("1 para conferir");
    expect(within(card("experiences")).getByText("Confira experiences end.")).toBeInTheDocument();
    expect(within(card("experiences")).queryByText("Confira education end.")).not.toBeInTheDocument();
    expect(screen.getAllByText("Confira education end.")).toHaveLength(1);
    expect(countNotes(store.get().draft!, ["education", 0])).toBe(1);
    expect(profile().education[0].id).toBe("universidade");

    const shown = within(card("experiences")).getByText("Confira experiences end.");
    card("experiences").open = true;
    await user.click(within(shown.parentElement!).getByRole("button", { name: "Está certo" }));
    expect(left(store.get().draft!)).toEqual(["education end"]);
    expect(screen.getByText("Confira education end.")).toBeInTheDocument();
  });

  it.each([
    ["experiences", "education end"],
    ["education", "experiences end"],
  ])("remover de %s guarda a nota da outra", (list, kept) => {
    const next = draftReducer(sameId(), { type: "remove", list: [list], index: 0 });
    expect(left(next)).toEqual([kept]);
  });
});

it("uma experiência e um item com o mesmo id não dividem notas", () => {
  const draft = sampleDraft();
  draft.profile.experiences[1].id = "nimbus-1";
  draft.notes = [note("bullets", "nimbus-1", "text"), note("experiences", "nimbus-1", "role")];
  expect(countNotes(draft, ["experiences", 1])).toBe(1);
  expect(countNotes(draft, ["experiences", 0, "bullets", 0])).toBe(1);
  expect(left(draftReducer(draft, { type: "remove", list: ["experiences"], index: 1 }))).toEqual(["bullets text"]);
  const list = ["experiences", 0, "bullets"];
  expect(left(draftReducer(draft, { type: "remove", list, index: 0 }))).toEqual(["experiences role"]);
});

describe("uma skill e um idioma com o mesmo nome", () => {
  function sameName() {
    const draft = sampleDraft();
    draft.profile.skills[0].name = "Go";
    draft.profile.languages[0].name = "Go";
    draft.notes = [note("skills", "Go", "name"), note("languages", "Go", "name")];
    return draft;
  }
  const owners = (draft: ProfileDraft) => draft.notes.map((each) => [each.list, each.itemId]);

  it("cada um conta só a sua", () => {
    expect(countNotes(sameName(), ["skills", 0])).toBe(1);
    expect(countNotes(sameName(), ["languages", 0])).toBe(1);
  });

  it("renomear um leva só a nota dele", () => {
    const skill = draftReducer(sameName(), { type: "renameSkill", index: 0, name: "Golang" });
    expect(owners(skill)).toEqual([["skills", "Golang"], ["languages", "Go"]]);
    const language = draftReducer(sameName(), { type: "set", path: ["languages", 0, "name"], value: "Gaulês" });
    expect(owners(language)).toEqual([["skills", "Go"], ["languages", "Gaulês"]]);
  });

  it("remover um guarda a do outro", () => {
    const next = draftReducer(sameName(), { type: "remove", list: ["skills"], index: 0 });
    expect(owners(next)).toEqual([["languages", "Go"]]);
  });
});
