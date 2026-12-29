import { Profiler } from "react";
import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Field } from "@/components/profile-editor/field";
import { view } from "@/components/profile-editor/test-data";
import { renderEditor } from "@/components/profile-editor/test-render";

afterEach(cleanup);

const issue = { path: "education.0.course", message: "Preencha este campo." };
const course = () => screen.getByRole("textbox", { name: "Curso" });

describe("Field", () => {
  it("liga o valor, a pendência e a nota ao campo", () => {
    renderEditor(<Field path={["education", 0, "course"]} label="Curso" />, view(undefined, [issue]));
    expect(course()).toHaveValue("Sistemas");
    expect(course()).toHaveAttribute("aria-invalid", "true");
    expect(course()).toHaveAccessibleDescription(
      "Preencha este campo. Não achei este texto no PDF. Confira. Está certo",
    );
  });

  it("digitar muda o rascunho e tira a pendência", async () => {
    const { user, profile } = renderEditor(
      <Field path={["education", 0, "course"]} label="Curso" />,
      view(undefined, [issue]),
    );
    await user.type(course(), "!");
    expect(profile().education[0].course).toBe("Sistemas!");
    expect(course()).not.toHaveAttribute("aria-invalid");
  });

  it('"Está certo" tira só a nota e devolve o foco ao campo', async () => {
    const { user, store } = renderEditor(<Field path={["education", 0, "course"]} label="Curso" />);
    await user.click(screen.getByRole("button", { name: "Está certo" }));
    expect(screen.queryByText(/Não achei/)).not.toBeInTheDocument();
    expect(store.get().draft!.notes).toHaveLength(5);
    expect(course()).toHaveFocus();
  });

  it("digitar em um campo não redesenha os outros", async () => {
    let renders = 0;
    const { user } = renderEditor(
      <>
        <Field path={["education", 0, "course"]} label="Curso" />
        <Profiler id="other" onRender={() => renders++}>
          <Field path={["education", 0, "institution"]} label="Instituição" />
        </Profiler>
      </>,
    );
    const before = renders;
    await user.type(course(), "abc");
    expect(renders).toBe(before);
  });
});
