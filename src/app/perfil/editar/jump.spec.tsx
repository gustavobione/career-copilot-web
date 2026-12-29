// "Faltam N campos" reaching what is inside closed cards, blocks and a filtered list.
import { cleanup, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { button, saved, serve, server, setup } from "@/app/perfil/editar/editor-server";
import { sampleDraft, view } from "@/components/profile-editor/test-data";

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

/** Whether every block around the element is open. */
function reachable(element: Element) {
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (node instanceof HTMLDetailsElement && !node.open) return false;
    if (node.hidden) return false;
  }
  return true;
}
const closeAll = () => document.querySelectorAll("details").forEach((each) => (each.open = false));

describe("o salto até a pendência", () => {
  it('abre o cartão e o bloco "Inglês" antes de dar o foco', async () => {
    const path = "experiences.1.bullets.0.translations.en.text";
    server.draft = view(sampleDraft(), [{ path, message: "Falta o texto em inglês." }]);
    const { user } = await setup();
    closeAll();
    await user.click(button("Falta 1 campo"));
    const field = document.querySelector(`[data-path="${path}"]`)!;
    expect(field).toHaveFocus();
    expect(reachable(field)).toBe(true);
  });

  it('abre o "Mais" e desliga o "Só sem nível" quando ele esconde o alvo', async () => {
    const draft = sampleDraft();
    draft.profile.skills[1].level = "";
    const path = "skills.0.translations.en.name";
    server.draft = view(draft, [{ path, message: "Confira." }]);
    const { user } = await setup();
    const filter = screen.getByRole("checkbox", { name: "Só sem nível" });
    await user.click(filter);
    closeAll();
    await user.click(button("Falta 1 campo"));
    const field = document.querySelector(`[data-path="${path}"]`)!;
    expect(field).toHaveFocus();
    expect(reachable(field)).toBe(true);
    expect(filter).not.toBeChecked();
  });

  it("deixa o filtro quando o alvo está à vista", async () => {
    const draft = sampleDraft();
    draft.profile.skills[1].level = "";
    server.draft = view(draft, [{ path: "skills.1.level", message: "Escolha uma opção." }]);
    const { user } = await setup();
    const filter = screen.getByRole("checkbox", { name: "Só sem nível" });
    await user.click(filter);
    await user.click(button("Falta 1 campo"));
    expect(within(screen.getByRole("listitem", { name: "Git" })).getByRole("combobox", { name: "Nível" })).toHaveFocus();
    expect(filter).toBeChecked();
  });

  it("numa versão fechada, as linhas já existem quando a tela rola até o alvo", async () => {
    const draft = sampleDraft();
    draft.profile.variants[0].skillNames = [];
    server.draft = view(draft, [{ path: "variants.0.skillNames", message: "Escolha uma skill." }]);
    const { user } = await setup();
    // What is above the target must be in place by then, or it pushes the target away.
    let itemsOnScroll = -1;
    Element.prototype.scrollIntoView = function (this: Element) {
      itemsOnScroll = this.closest("details")!.querySelectorAll("[data-text]").length;
    };
    try {
      await user.click(button("Falta 1 campo"));
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
    const field = document.querySelector('[data-path="variants.0.skillNames"]')!;
    expect(field).toHaveFocus();
    expect(reachable(field)).toBe(true);
    // The four items of the profile and the two skills, all outside of the version or in it.
    expect(itemsOnScroll).toBeGreaterThanOrEqual(6);
  });

  it("vai à lista inteira de itens pelo botão de adicionar", async () => {
    const draft = sampleDraft();
    draft.profile.experiences[1].bullets = [];
    server.draft = view(draft, [{ path: "experiences.1.bullets", message: "Adicione um item." }]);
    const { user } = await setup();
    await user.click(button("Falta 1 campo"));
    const field = document.querySelector('[data-path="experiences.1.bullets"]')!;
    expect(field).toHaveFocus();
    expect(reachable(field)).toBe(true);
  });
});

it("o texto editado num item é salvo no rascunho do servidor", async () => {
  const { user } = await setup();
  const box = document.querySelector<HTMLTextAreaElement>('[data-path="experiences.0.bullets.0.text"]')!;
  await user.clear(box);
  await user.type(box, "Texto novo");
  await saved();
  expect(server.draft!.draft.profile.experiences[0].bullets[0].text).toBe("Texto novo");
});
