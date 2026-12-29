import type { ComponentProps } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DraftForm } from "@/app/perfil/editar/draft-form";
import type { EditorSession } from "@/app/perfil/editar/use-editor-session";
import { createEditorStore, EditorProvider } from "@/components/profile-editor/editor-store";
import { sampleDraft, view } from "@/components/profile-editor/test-data";

/** Which controls and sections of the real form rendered. */
const rendered = vi.hoisted(() => [] as string[]);

vi.mock("@/components/ui/input", async (original) => {
  const { Input } = await original<typeof import("@/components/ui/input")>();
  return {
    Input: (props: ComponentProps<typeof Input>) => {
      rendered.push((props as { "data-path"?: string })["data-path"] ?? "input");
      return <Input {...props} />;
    },
  };
});
vi.mock("@/components/ui/native-select", async (original) => {
  const actual = await original<typeof import("@/components/ui/native-select")>();
  return {
    ...actual,
    NativeSelect: (props: ComponentProps<typeof actual.NativeSelect>) => {
      rendered.push((props as { "data-path"?: string })["data-path"] ?? "select");
      return <actual.NativeSelect {...props} />;
    },
  };
});
vi.mock("@/components/profile-editor/section", async (original) => {
  const actual = await original<typeof import("@/components/profile-editor/section")>();
  return {
    ...actual,
    Section: (props: ComponentProps<typeof actual.Section>) => {
      rendered.push(props.title);
      return <actual.Section {...props} />;
    },
  };
});

afterEach(cleanup);

const issues = [
  { path: "identity.location", message: "Preencha este campo." },
  { path: "education.0.institution", message: "Preencha este campo." },
  { path: "experiences.0.company", message: "Preencha este campo." },
];

function setup() {
  const user = userEvent.setup();
  const store = createEditorStore(view(sampleDraft(), issues));
  const form = (actionError = "") => (
    <EditorProvider store={store}>
      <DraftForm session={{ store, actionError } as EditorSession} />
    </EditorProvider>
  );
  const { rerender } = render(form());
  rendered.length = 0;
  return { user, store, fail: (message: string) => rerender(form(message)) };
}

const box = (name: string) => screen.getAllByRole("textbox", { name })[0];
const others = (typed: string) => rendered.filter((path) => path !== typed);

describe("o que se redesenha no formulário inteiro", () => {
  it.each([
    ["sem pendência", "Nome", "identity.name"],
    ["com pendência", "Onde moro", "identity.location"],
    ["dentro de uma formação", "Instituição", "education.0.institution"],
  ])("digitar num campo %s só redesenha ele", async (_, name, path) => {
    const { user } = setup();
    await user.type(box(name), "xy");
    expect(rendered).toContain(path);
    expect(others(path)).toEqual([]);
  });

  it("a resposta do salvamento, o bloqueio e um erro não redesenham os campos", async () => {
    const { store, fail } = setup();
    store.confirm(0, view(sampleDraft(), structuredClone(issues)));
    store.patch({ phase: "publishing" });
    store.patch({ phase: "ready" });
    fail("Não deu para salvar.");
    await screen.findByText("Não deu para salvar.");
    expect(rendered).toEqual([]);
  });
});
