import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EducationSection } from "@/components/profile-editor/education-section";
import { view } from "@/components/profile-editor/test-data";
import { renderEditor } from "@/components/profile-editor/test-render";

afterEach(cleanup);

const item = (n: number) => within(screen.getByRole("group", { name: `Formação ${n}` }));
const button = (name: string) => screen.getByRole("button", { name });

describe("formação", () => {
  it("mostra os rótulos em português e o campo em inglês", async () => {
    const { user, profile } = renderEditor(<EducationSection />);
    expect(item(1).getByRole("combobox", { name: "Tipo" })).toHaveDisplayValue("Graduação");
    await user.selectOptions(item(1).getByRole("combobox", { name: "Situação" }), "Trancado");
    await user.type(item(1).getByRole("textbox", { name: "Curso: Em inglês" }), "Systems");
    expect(profile().education[0].status).toBe("TRANCADO");
    expect(profile().education[0].translations.en.course).toBe("Systems");
  });

  it("data só com o ano: campo vazio, o ano guardado e o pedido do mês", () => {
    const issue = { path: "education.0.end", message: "Informe o mês e o ano." };
    const { profile } = renderEditor(<EducationSection />, view(undefined, [issue]));
    const end = item(1).getByLabelText("Fim");
    expect(end).toHaveValue("");
    expect(end).toHaveAccessibleDescription("O CV só traz o ano (2024). Escolha o mês.");
    expect(profile().education[0].end).toBe("2024");
    fireEvent.change(end, { target: { value: "2024-07" } });
    expect(profile().education[0].end).toBe("2024-07");
    expect(end).not.toHaveAccessibleDescription();
  });

  it('"Sem data de fim" grava null; desmarcar deixa vazio', async () => {
    const { user, profile } = renderEditor(<EducationSection />);
    const open = item(2).getByRole("checkbox", { name: "Sem data de fim" });
    await user.click(open);
    expect(profile().education[1].end).toBeNull();
    expect(item(2).getByLabelText("Fim")).toBeDisabled();
    await user.click(open);
    expect(profile().education[1].end).toBe("");
  });

  it("adiciona com id novo e remove levando o foco ao próximo ou ao adicionar", async () => {
    const { user, profile } = renderEditor(<EducationSection />);
    await user.click(button("Adicionar formação"));
    await user.click(button("Adicionar formação"));
    const ids = profile().education.map((education) => education.id);
    expect(new Set(ids).size).toBe(4);
    expect(ids[3]).toMatch(/^[a-z0-9-]+$/);
    await user.click(button("Remover formação 1"));
    expect(item(1).getByRole("textbox", { name: "Instituição" })).toHaveFocus();
    await user.click(button("Remover formação 3"));
    expect(button("Adicionar formação")).toHaveFocus();
  });
});
