import { cleanup, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MonthField } from "@/components/profile-editor/month-field";
import { sampleDraft, view } from "@/components/profile-editor/test-data";
import { renderEditor } from "@/components/profile-editor/test-render";

const nativeType = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "type")!.get!;

// Desktop Firefox and Safari have no month picker: such an input answers "text".
beforeEach(() => {
  vi.spyOn(HTMLInputElement.prototype, "type", "get").mockImplementation(function (this: HTMLInputElement) {
    return this.getAttribute("type") === "month" ? "text" : nativeType.call(this);
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const YEAR = /O CV só traz o ano/;
const start = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Início" });

function setup(value: string) {
  const draft = sampleDraft();
  draft.profile.education[0].start = value;
  const result = renderEditor(<MonthField path={["education", 0, "start"]} label="Início" />, view(draft));
  return { ...result, stored: () => result.profile().education[0].start };
}

describe("mês sem seletor no navegador", () => {
  it("diz o formato", () => {
    setup("2023-01");
    expect(start()).toHaveAttribute("type", "text");
    expect(start()).toHaveAttribute("placeholder", "AAAA-MM");
    expect(start()).toHaveAccessibleDescription("Formato: AAAA-MM.");
  });

  it("digita um mês letra por letra, sem limpar nem falar em ano", async () => {
    const { user, stored } = setup("");
    let typed = "";
    for (const character of "2024-07") {
      await user.type(start(), character);
      typed += character;
      expect(start()).toHaveValue(typed);
      expect(screen.queryByText(YEAR)).not.toBeInTheDocument();
    }
    expect(stored()).toBe("2024-07");
  });

  it("um mês pela metade que o servidor recusa pede o formato", () => {
    const draft = sampleDraft();
    draft.profile.education[0].start = "2024-0";
    renderEditor(
      <MonthField path={["education", 0, "start"]} label="Início" />,
      view(draft, [{ path: "education.0.start", message: "Texto inválido." }]),
    );
    expect(start()).toHaveValue("2024-0");
    expect(screen.getByText("Use o formato AAAA-MM.")).toBeInTheDocument();
    expect(screen.queryByText("Texto inválido.")).not.toBeInTheDocument();
  });

  it("o ano que veio no rascunho fica até haver um mês", async () => {
    const { user, stored } = setup("2024");
    expect(start()).toHaveValue("");
    expect(screen.getByText(YEAR)).toBeInTheDocument();
    await user.type(start(), "2025-0");
    expect(start()).toHaveValue("2025-0");
    expect(stored()).toBe("2024");
    expect(screen.getByText(/só traz o ano \(2024\)/)).toBeInTheDocument();
    await user.type(start(), "3");
    expect(stored()).toBe("2025-03");
    expect(screen.queryByText(YEAR)).not.toBeInTheDocument();
  });

  it("o que fica pela metade é o que vai para o rascunho, para não valer o mês antigo", async () => {
    const { user, stored } = setup("2023-01");
    await user.type(start(), "{Backspace}");
    expect(start()).toHaveValue("2023-0");
    expect(stored()).toBe("2023-0");
  });

  it("outro rascunho no lugar apaga o que estava digitado", async () => {
    const { user, store } = setup("");
    await user.type(start(), "20");
    const other = sampleDraft();
    other.profile.education[0].start = "2019-05";
    store.load(view(other));
    await vi.waitFor(() => expect(start()).toHaveValue("2019-05"));
  });
});
