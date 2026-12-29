import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useSlice } from "@/components/profile-editor/editor-store";
import { Item, useRemoval } from "@/components/profile-editor/section";
import { renderEditor } from "@/components/profile-editor/test-render";

afterEach(cleanup);

const OUTER = ["experiences"];
const INNER = ["experiences", 0, "bullets"];

/** A list inside an item of another, as Task 8 nests them: the inner add button comes first. */
function Nested() {
  const count = useSlice((state) => state.draft!.profile.experiences.length);
  const { ref, remove } = useRemoval(OUTER);
  return (
    <div ref={ref}>
      {Array.from({ length: count }, (_, index) => (
        <Item key={index} list={OUTER} legend={`Experiência ${index + 1}`}>
          <button data-add={INNER.join(".")}>Adicionar item</button>
          <button onClick={() => remove(index)}>Remover {index + 1}</button>
        </Item>
      ))}
      <button data-add={OUTER.join(".")}>Adicionar experiência</button>
    </div>
  );
}

describe("useRemoval", () => {
  it("sem próximo, o foco vai ao botão de adicionar da própria lista", async () => {
    const { user } = renderEditor(<Nested />);
    await user.click(screen.getByRole("button", { name: "Remover 2" }));
    expect(screen.getByRole("button", { name: "Adicionar experiência" })).toHaveFocus();
  });
});
