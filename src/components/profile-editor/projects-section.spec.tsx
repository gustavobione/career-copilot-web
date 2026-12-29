import { cleanup, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ProjectsSection } from "@/components/profile-editor/projects-section";
import { sampleDraft, view } from "@/components/profile-editor/test-data";
import { renderEditor } from "@/components/profile-editor/test-render";

afterEach(cleanup);

const cards = () => [...document.querySelectorAll<HTMLDetailsElement>('details[data-item="projects"]')];
const button = (name: string) => screen.getByRole("button", { name });

describe("cartões de projeto", () => {
  it("edita o projeto e os itens dele", async () => {
    const { user, profile } = renderEditor(
      <ProjectsSection />,
      view(sampleDraft(), [{ path: "projects.0.description", message: "Preencha este campo." }]),
    );
    const card = within(cards()[0]);
    expect(cards()[0].querySelector("summary")).toHaveTextContent("Loja1 pendência");
    await user.type(card.getByRole("textbox", { name: "Nome do projeto" }), " A");
    await user.type(card.getByRole("textbox", { name: "Endereço (opcional)" }), "https://example.com");
    await user.type(card.getByRole("textbox", { name: "Descrição" }), "!");
    await user.type(card.getByRole("textbox", { name: "Descrição: Em inglês" }), "Shop");
    await user.click(card.getByRole("button", { name: "Adicionar item" }));
    await user.keyboard("Novo");
    expect(profile().projects[0]).toMatchObject({
      name: "Loja A",
      url: "https://example.com",
      description: "Loja de exemplo!",
      translations: { en: { description: "Shop" } },
    });
    expect(profile().projects[0].bullets[1]).toMatchObject({ id: "loja-2", text: "Novo" });
  });

  it("adiciona com id único e remove perguntando, tirando os itens das versões", async () => {
    const { user, profile } = renderEditor(<ProjectsSection />);
    await user.click(button("Adicionar projeto"));
    expect(profile().projects[1]).toMatchObject({ id: "projeto-1", name: "", bullets: [] });
    expect(cards()[1].open).toBe(true);
    await user.click(button("Remover projeto 1"));
    const dialog = within(screen.getByRole("alertdialog"));
    expect(dialog.getByRole("heading")).toHaveTextContent("Remover o projeto Loja?");
    await user.click(dialog.getByRole("button", { name: "Remover" }));
    expect(profile().projects.map((each) => each.id)).toEqual(["projeto-1"]);
    expect(profile().variants[0].bulletIds).not.toContain("loja-1");
  });
});
