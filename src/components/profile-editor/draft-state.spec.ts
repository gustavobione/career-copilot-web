import { describe, expect, it } from "vitest";
import { draftReducer, newId, noteTarget, type DraftAction } from "@/components/profile-editor/draft-state";
import { sampleDraft } from "@/components/profile-editor/test-data";

function freeze<T>(value: T): T {
  if (value && typeof value === "object") Object.values(value).forEach(freeze);
  return Object.freeze(value);
}

/** Frozen, so that a change to the input throws. */
const draft = () => freeze(sampleDraft());
const apply = (action: DraftAction, from = draft()) => draftReducer(from, action);
const noteIds = (state: ReturnType<typeof sampleDraft>) => state.notes.map((note) => note.id);

describe("set", () => {
  it("troca o valor e compartilha o resto", () => {
    const before = draft();
    const after = apply({ type: "set", path: ["identity", "name"], value: "Bia Exemplo" }, before);
    expect(after.profile.identity.name).toBe("Bia Exemplo");
    expect(before.profile.identity.name).toBe("Ana Exemplo");
    expect(after.profile.targets).toBe(before.profile.targets);
    expect(after.profile.identity.links).toBe(before.profile.identity.links);
    expect(after.notes).toBe(before.notes);
  });

  it.each([
    [["identity", "apelido"]],
    [["education", 5, "course"]],
    [["education", 0, "translations", "fr", "course"]],
  ])("caminho que não existe (%j) devolve o mesmo rascunho", (path) => {
    const before = draft();
    expect(apply({ type: "set", path, value: "x" }, before)).toBe(before);
  });

  it("mudar o nome de um idioma leva as notas dele", () => {
    const after = apply({ type: "set", path: ["languages", 0, "name"], value: "Ingles" });
    expect(after.notes.find((note) => note.id === "note-2")!.itemId).toBe("Ingles");
  });

  it("sem nome em português, a chave é o nome em inglês", () => {
    const after = apply({ type: "set", path: ["languages", 0, "name"], value: "" });
    expect(after.notes.find((note) => note.id === "note-2")!.itemId).toBe("English");
  });

  it("passar pelo nome de outro idioma não leva as notas dele", () => {
    let state = apply({ type: "set", path: ["languages", 1, "name"], value: "Inglês" });
    state = apply({ type: "set", path: ["languages", 1, "name"], value: "Inglês antigo" }, state);
    expect(state.notes.find((note) => note.id === "note-2")!.itemId).toBe("Inglês");
  });
});

describe("add, remove e move", () => {
  it("add põe no fim da lista", () => {
    const after = apply({ type: "add", list: ["targets", "cities"], item: "Cidade Exemplo" });
    expect(after.profile.targets.cities).toEqual(["Cidade Exemplo"]);
  });

  it("add e remove em lista que não existe não mudam nada", () => {
    const before = draft();
    expect(apply({ type: "add", list: ["identity", "name"], item: "x" }, before)).toBe(before);
    expect(apply({ type: "remove", list: ["education"], index: 9 }, before)).toBe(before);
  });

  it("remover experiência tira os bullets dela das variantes e as notas", () => {
    const after = apply({ type: "remove", list: ["experiences"], index: 0 });
    expect(after.profile.experiences.map((item) => item.id)).toEqual(["acme"]);
    expect(after.profile.variants[0].bulletIds).toEqual(["acme-1", "loja-1"]);
    expect(noteIds(after)).toEqual(["note-1", "note-2", "note-4", "note-6"]);
  });

  it("remover projeto também", () => {
    const after = apply({ type: "remove", list: ["projects"], index: 0 });
    expect(after.profile.variants[0].bulletIds).toEqual(["nimbus-1", "acme-1", "nimbus-2"]);
  });

  it("remover um bullet tira das variantes e apaga a nota dele", () => {
    const after = apply({ type: "remove", list: ["experiences", 0, "bullets"], index: 0 });
    expect(after.profile.variants[0].bulletIds).toEqual(["acme-1", "loja-1", "nimbus-2"]);
    expect(noteIds(after)).not.toContain("note-3");
  });

  it("remover skill tira dos bullets e das variantes", () => {
    const after = apply({ type: "remove", list: ["skills"], index: 0 });
    expect(after.profile.experiences[0].bullets[0].skills).toEqual([]);
    expect(after.profile.experiences[1].bullets[0].skills).toEqual(["Git"]);
    expect(after.profile.variants[0].skillNames).toEqual(["Git"]);
    expect(noteIds(after)).not.toContain("note-4");
  });

  it("remover variante tira o arquivo dela", () => {
    const after = apply({ type: "remove", list: ["variants"], index: 0 });
    expect(after.files).toEqual([]);
    expect(noteIds(after)).not.toContain("note-6");
  });

  it("remover formação ou idioma apaga as notas", () => {
    expect(noteIds(apply({ type: "remove", list: ["education"], index: 0 }))).not.toContain("note-1");
    expect(noteIds(apply({ type: "remove", list: ["languages"], index: 0 }))).not.toContain("note-2");
  });

  it("move troca com o vizinho e não sai da lista", () => {
    const after = apply({ type: "move", list: ["education"], index: 0, by: 1 });
    expect(after.profile.education.map((item) => item.id)).toEqual(["curso", "faculdade"]);
    const before = draft();
    expect(apply({ type: "move", list: ["education"], index: 0, by: -1 }, before)).toBe(before);
  });
});

describe("renameSkill e dismissNote", () => {
  it("renomear atualiza bullets, variantes e notas", () => {
    const after = apply({ type: "renameSkill", index: 0, name: "React.js" });
    expect(after.profile.skills[0].name).toBe("React.js");
    expect(after.profile.experiences[1].bullets[0].skills).toEqual(["React.js", "Git"]);
    expect(after.profile.variants[0].skillNames).toEqual(["React.js", "Git"]);
    expect(after.notes.find((note) => note.id === "note-4")!.itemId).toBe("React.js");
  });

  it.each(["", "   ", "git", "GIT"])("nome %j não é aceito", (name) => {
    const before = draft();
    expect(apply({ type: "renameSkill", index: 0, name }, before)).toBe(before);
  });

  it("aceita trocar só as maiúsculas do próprio nome", () => {
    const after = apply({ type: "renameSkill", index: 0, name: "REACT" });
    expect(after.profile.skills[0].name).toBe("REACT");
  });

  it("dismissNote tira só aquela nota", () => {
    expect(noteIds(apply({ type: "dismissNote", id: "note-2" }))).toEqual([
      "note-1",
      "note-3",
      "note-4",
      "note-5",
      "note-6",
    ]);
  });
});

describe("noteTarget e newId", () => {
  it.each([
    [["education", 0, "course"], ["education", "faculdade", "course"]],
    [["experiences", 0, "bullets", 0, "text"], ["bullets", "nimbus-1", "text"]],
    [["experiences", 0, "translations", "en", "role"], ["experiences", "nimbus", "translations.en.role"]],
    [["skills", 0, "name"], ["skills", "React", "name"]],
    [["languages", 0, "translations", "en", "level"], ["languages", "Inglês", "translations.en.level"]],
    [["identity", "name"], null],
  ])("%j → %j", (path, target) => {
    expect(noteTarget(draft(), path)).toEqual(target && { list: target[0], itemId: target[1], field: target[2] });
  });

  it("newId não repete nenhum id do rascunho", () => {
    expect(newId(draft(), "formacao")).toBe("formacao-1");
    const taken = apply({ type: "set", path: ["experiences", 0, "id"], value: "formacao-1" });
    expect(newId(taken, "formacao")).toBe("formacao-2");
    expect(newId(taken, "formacao")).toMatch(/^[a-z0-9-]+$/);
  });
});

describe("notas de itens com o mesmo id", () => {
  it("remover um item não leva a nota de uma experiência que tem o mesmo id", () => {
    const draft = sampleDraft();
    // As the merge numbers them: a second experience at Nimbus, and the items of the first.
    draft.profile.experiences[1].id = "nimbus-2";
    draft.notes = [
      { id: "a", list: "experiences", itemId: "nimbus-2", field: "company", message: "Da experiência." },
      { id: "b", list: "bullets", itemId: "nimbus-2", field: "text", message: "Do item." },
    ];
    const next = draftReducer(draft, { type: "remove", list: ["experiences", 0, "bullets"], index: 1 });
    expect(next.notes.map((note) => note.id)).toEqual(["a"]);
  });
});

it("mover pode trocar duas posições que não são vizinhas", () => {
  const draft = sampleDraft();
  const list = ["variants", 0, "bulletIds"];
  const next = draftReducer(draft, { type: "move", list, index: 3, by: -3 });
  expect(next.profile.variants[0].bulletIds).toEqual(["nimbus-2", "acme-1", "loja-1", "nimbus-1"]);
});
