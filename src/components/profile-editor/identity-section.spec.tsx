import { cleanup, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { IdentitySection } from "@/components/profile-editor/identity-section";
import { renderEditor } from "@/components/profile-editor/test-render";

afterEach(cleanup);

const link = (n: number) => screen.getByRole("group", { name: `Link ${n}` });
const button = (name: string) => screen.getByRole("button", { name });

describe("dados pessoais", () => {
  it("edita os campos", async () => {
    const { user, profile } = renderEditor(<IdentitySection />);
    await user.type(screen.getByRole("textbox", { name: "Telefone" }), "000");
    expect(screen.getByRole("textbox", { name: "E-mail" })).toHaveValue("ana@example.com");
    expect(profile().identity.phone).toBe("000");
  });

  it("adiciona um link vazio", async () => {
    const { user, profile } = renderEditor(<IdentitySection />);
    await user.click(button("Adicionar link"));
    expect(profile().identity.links[2]).toEqual({ label: "", url: "" });
  });

  it("depois de remover, o foco vai ao próximo link ou ao botão de adicionar", async () => {
    const { user } = renderEditor(<IdentitySection />);
    await user.click(button("Remover link 1"));
    expect(within(link(1)).getByRole("textbox", { name: "Nome do link" })).toHaveValue("Blog");
    expect(within(link(1)).getByRole("textbox", { name: "Nome do link" })).toHaveFocus();
    await user.click(button("Remover link 1"));
    expect(button("Adicionar link")).toHaveFocus();
  });
});
