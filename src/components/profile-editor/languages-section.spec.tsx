import { cleanup, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LanguagesSection } from "@/components/profile-editor/languages-section";
import { renderEditor } from "@/components/profile-editor/test-render";

afterEach(cleanup);

const item = (n: number) => within(screen.getByRole("group", { name: `Idioma ${n}` }));

describe("idiomas", () => {
  it("a nota segue o idioma quando o nome muda", async () => {
    const { user, profile } = renderEditor(<LanguagesSection />);
    await user.type(item(1).getByRole("textbox", { name: "Idioma" }), " americano");
    expect(profile().languages[0].name).toBe("Inglês americano");
    expect(item(1).getByRole("textbox", { name: "Nível" })).toHaveAccessibleDescription(
      /Confira o nível\./,
    );
  });

  it("adiciona, edita os campos em inglês e remove", async () => {
    const { user, profile } = renderEditor(<LanguagesSection />);
    await user.click(screen.getByRole("button", { name: "Adicionar idioma" }));
    await user.type(item(3).getByRole("textbox", { name: "Nível: Em inglês" }), "Basic");
    expect(profile().languages[2].translations.en).toEqual({ name: "", level: "Basic" });
    await user.click(screen.getByRole("button", { name: "Remover idioma 3" }));
    expect(screen.getByRole("button", { name: "Adicionar idioma" })).toHaveFocus();
    expect(profile().languages).toHaveLength(2);
  });
});
