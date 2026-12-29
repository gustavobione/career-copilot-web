import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TargetsSection } from "@/components/profile-editor/targets-section";
import { renderEditor } from "@/components/profile-editor/test-render";

afterEach(cleanup);

const textbox = (name: string) => screen.getByRole("textbox", { name });
const button = (name: string) => screen.getByRole("button", { name });
const checkbox = (name: string) => screen.getByRole("checkbox", { name });

describe("o que procuro", () => {
  it("adiciona cargo pelo botão e cidade por Enter", async () => {
    const { user, profile } = renderEditor(<TargetsSection />);
    await user.type(textbox("Cargo"), " Back-end ");
    await user.click(button("Adicionar cargo"));
    expect(profile().targets.roles).toEqual(["QA", "Front-end", "Back-end"]);
    expect(textbox("Cargo")).toHaveValue("");
    await user.type(textbox("Cidade"), "Cidade Exemplo{Enter}");
    expect(profile().targets.cities).toEqual(["Cidade Exemplo"]);
  });

  it.each(["   ", "qa", " QA "])("não adiciona %j", async (text) => {
    const { user, profile } = renderEditor(<TargetsSection />);
    await user.type(textbox("Cargo"), `${text}{Enter}`);
    expect(profile().targets.roles).toEqual(["QA", "Front-end"]);
  });

  it("remove um cargo e leva o foco ao próximo, depois ao botão de adicionar", async () => {
    const { user, profile } = renderEditor(<TargetsSection />);
    await user.click(button("Remover QA"));
    expect(button("Remover Front-end")).toHaveFocus();
    await user.click(button("Remover Front-end"));
    expect(button("Adicionar cargo")).toHaveFocus();
    expect(profile().targets.roles).toEqual([]);
  });

  it("marca e desmarca contratos, na ordem da lista", async () => {
    const { user, profile } = renderEditor(<TargetsSection />);
    await user.click(checkbox("CLT"));
    expect(profile().targets.contracts).toEqual(["CLT", "PJ"]);
    await user.click(checkbox("PJ"));
    await user.click(checkbox("Híbrido"));
    expect(profile().targets.contracts).toEqual(["CLT"]);
    expect(profile().targets.workModels).toEqual(["REMOTO", "HIBRIDO"]);
  });

  it("salário só aceita números inteiros, e vazio é null", async () => {
    const { user, profile } = renderEditor(<TargetsSection />);
    await user.type(textbox("Salário mínimo"), "7.5a00");
    expect(profile().targets.salaryMin).toBe(7500);
    await user.clear(textbox("Salário desejado"));
    expect(profile().targets.salaryTarget).toBeNull();
  });
});
