// Every issue and note the API can produce has a place on the screen.
import { cleanup, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { button, serve, server, setup } from "@/app/perfil/editar/editor-server";
import { sampleDraft, view } from "@/components/profile-editor/test-data";
import type { ProfileDraft } from "@/lib/api/browser";

vi.mock("@/lib/api/browser", () => ({
  getDraft: vi.fn(),
  getProfile: vi.fn(),
  saveDraft: vi.fn(),
  startDraft: vi.fn(),
  discardDraft: vi.fn(),
  publishDraft: vi.fn(),
}));
vi.mock("@/app/perfil/actions", () => ({ profileChangedAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

beforeEach(serve);

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const under = (prefix: string, fields: string[]) => fields.map((field) => `${prefix}.${field}`);

/** The paths `draftIssues` and `ProfileSchema` can point at that have a field. */
const WITH_A_FIELD = [
  ...under("identity", ["name", "location", "email", "phone", "links.0.label", "links.0.url"]),
  ...under("targets", ["roles.0", "contracts.0", "workModels.0", "cities.0", "salaryMin", "salaryTarget"]),
  ...under("experiences.0", ["company", "role", "contract", "start", "end", "context", "bullets.0"]),
  ...under("experiences.0", ["translations.en.role", "translations.en.context"]),
  ...under("experiences.0.bullets.0", ["text", "translations.en.text", "skills.0"]),
  "experiences.1.bullets",
  ...under("projects.0", ["name", "url", "description", "translations.en.description"]),
  ...under("projects.0.bullets.0", ["text", "translations.en.text", "skills.0"]),
  ...under("skills.0", ["name", "category", "level", "aliases.0", "translations.en.name"]),
  ...under("education.0", ["institution", "course", "kind", "start", "end", "status", "translations.en.course"]),
  ...under("languages.0", ["name", "level", "translations.en.name", "translations.en.level"]),
  ...under("variants.0", ["name", "lang", "headline", "summary", "sourceDocUrl"]),
  ...under("variants.0", ["bulletIds.0", "skillNames.0"]),
  ...under("variants.1", ["bulletIds", "skillNames"]),
];
/** Ids are made by the app: nothing to type them in. */
const WITHOUT_A_FIELD = [
  "experiences.0.id",
  "experiences.0.bullets.0.id",
  "projects.0.id",
  "education.0.id",
  "variants.0.id",
];

type List = ProfileDraft["notes"][number]["list"];

/** The list, item and field of every note the merge writes. */
const NOTES: [List, string, string][] = [
  ...["company", "role", "context", "start", "end", "translations.en.role", "translations.en.context"].map(
    (field): [List, string, string] => ["experiences", "nimbus", field],
  ),
  ...["text", "translations.en.text"].map((field): [List, string, string] => ["bullets", "nimbus-1", field]),
  ...["name", "url", "description", "translations.en.description"].map((field): [List, string, string] => ["projects", "loja", field]),
  ...["name", "translations.en.name"].map((field): [List, string, string] => ["skills", "React", field]),
  ...["institution", "course", "start", "end", "translations.en.course"].map(
    (field): [List, string, string] => ["education", "faculdade", field],
  ),
  ...["name", "level", "translations.en.name", "translations.en.level"].map(
    (field): [List, string, string] => ["languages", "Inglês", field],
  ),
  ...["headline", "summary"].map((field): [List, string, string] => ["variants", "qa-pt", field]),
];

function full(): ProfileDraft {
  const draft = sampleDraft();
  draft.profile.targets.cities = ["Cidade"];
  // With only the year, the field says so in its own words.
  draft.profile.education[0].end = "2024-12";
  draft.profile.skills[0].aliases = ["ReactJS"];
  draft.profile.experiences[1].bullets = [];
  draft.profile.variants.push({ ...draft.profile.variants[0], id: "vazia", bulletIds: [], skillNames: [] });
  draft.notes = NOTES.map(([list, itemId, field], index) => ({
    id: `n${index}`,
    list,
    itemId,
    field,
    message: `Nota ${index}.`,
  }));
  return draft;
}

const unlisted = () => screen.getByRole("list", { name: "Pendências sem campo nesta tela" });

describe("cada pendência e nota tem um lugar", () => {
  it("as pendências ficam num campo; só as sem campo vão para o topo", async () => {
    const issues = [...WITH_A_FIELD, ...WITHOUT_A_FIELD].map((path) => ({ path, message: `Sobre ${path}` }));
    server.draft = view(full(), issues);
    await setup();
    const fields = [...document.querySelectorAll<HTMLElement>("[data-path]")];
    for (const path of WITH_A_FIELD) {
      const own = fields.filter((field) => field.getAttribute("aria-describedby")?.length &&
        field.getAttribute("aria-describedby")!.split(" ").some((id) => document.getElementById(id)?.textContent?.split("Sobre ").includes(path)));
      // The most specific field only: never a list around it too.
      expect([path, own.length]).toEqual([path, 1]);
    }
    expect(within(unlisted()).getAllByRole("listitem")).toHaveLength(WITHOUT_A_FIELD.length);
  });

  it("as notas ficam junto do campo, com o seu botão", async () => {
    server.draft = view(full());
    await setup();
    for (const [index] of NOTES.entries()) {
      expect(screen.getByText(`Nota ${index}.`).closest("[data-frame]")).not.toBeNull();
    }
    expect(screen.queryByRole("list", { name: "Pendências sem campo nesta tela" })).not.toBeInTheDocument();
  });

  it('uma nota sem lugar aparece no topo com "Está certo"', async () => {
    const draft = sampleDraft();
    draft.notes = [
      { id: "a", list: "experiences", itemId: "sumiu", field: "company", message: "Primeira perdida." },
      { id: "b", list: "bullets", itemId: "nimbus-2", field: "salary", message: "Segunda perdida." },
    ];
    server.draft = view(draft);
    const { user } = await setup();
    expect(within(unlisted()).getAllByRole("listitem")).toHaveLength(2);
    // The item by its name, never by the id the app made; alone when it is gone.
    const texts = within(unlisted()).getAllByRole("listitem").map((each) => each.firstChild!.textContent);
    expect(texts).toEqual(["Primeira perdida.", "Experiência 1 (Nimbus), item 2: Segunda perdida."]);
    await user.click(within(unlisted()).getAllByRole("button", { name: "Está certo" })[0]);
    expect(unlisted()).not.toHaveTextContent("Primeira perdida.");
    expect(within(unlisted()).getByRole("button", { name: "Está certo" })).toHaveFocus();
    await user.click(within(unlisted()).getByRole("button", { name: "Está certo" }));
    expect(screen.queryByRole("list", { name: "Pendências sem campo nesta tela" })).not.toBeInTheDocument();
    expect(document.activeElement).not.toBe(document.body);
  });

  it("uma nota sem campo diz o nome do item da lista dela, mesmo com o id repetido", async () => {
    const draft = sampleDraft();
    draft.profile.education[0].id = "nimbus";
    draft.notes = [{ id: "a", list: "education", itemId: "nimbus", field: "salary", message: "Perdida." }];
    server.draft = view(draft);
    await setup();
    expect(within(unlisted()).getByRole("listitem").firstChild).toHaveTextContent("Formação 1: Perdida.");
  });

  it('"Está certo" tira só aquela nota', async () => {
    server.draft = view(sampleDraft());
    const { user } = await setup();
    const note = screen.getByText("Confira o item.");
    await user.click(within(note.parentElement!).getByRole("button", { name: "Está certo" }));
    expect(screen.queryByText("Confira o item.")).not.toBeInTheDocument();
    expect(screen.getByText("Confira a empresa.")).toBeInTheDocument();
    expect(screen.getByText("Confira a skill.")).toBeInTheDocument();
    expect(button("Salvar perfil")).toBeEnabled();
  });
});
