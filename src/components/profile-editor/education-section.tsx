import { newId } from "@/components/profile-editor/draft-state";
import { useEditor, useSlice } from "@/components/profile-editor/editor-store";
import { EnglishLabel } from "@/components/profile-editor/english-label";
import { Field, SelectField } from "@/components/profile-editor/field";
import { EDUCATION_KINDS, EDUCATION_STATUSES } from "@/components/profile-editor/labels";
import { MonthField } from "@/components/profile-editor/month-field";
import { Item, Section, useRemoval } from "@/components/profile-editor/section";
import { Button } from "@/components/ui/button";

const LIST = ["education"];

export function EducationSection() {
  const { store } = useEditor();
  // Ids never have spaces, and a string only changes when the list does.
  const ids = useSlice((state) => state.draft?.profile.education.map((item) => item.id).join(" ") ?? "");
  const { ref, remove } = useRemoval(LIST);

  function add() {
    const { draft } = store.get();
    if (!draft) return;
    const item = {
      id: newId(draft, "formacao"),
      institution: "",
      course: "",
      kind: "",
      start: "",
      end: "",
      status: "",
      translations: { en: { course: "" } },
    };
    store.dispatch({ type: "add", list: LIST, item });
  }

  return (
    <Section title="Formação">
      <div ref={ref} className="space-y-3">
        {ids
          .split(" ")
          .filter(Boolean)
          .map((id, index) => (
            <Item key={id} list={LIST} legend={`Formação ${index + 1}`}>
              <Field path={[...LIST, index, "institution"]} label="Instituição" />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field path={[...LIST, index, "course"]} label="Curso" />
                <Field
                  path={[...LIST, index, "translations", "en", "course"]}
                  label={<EnglishLabel of="Curso" />}
                  lang="en"
                />
                <SelectField path={[...LIST, index, "kind"]} label="Tipo" options={EDUCATION_KINDS} />
                <SelectField path={[...LIST, index, "status"]} label="Situação" options={EDUCATION_STATUSES} />
                <MonthField path={[...LIST, index, "start"]} label="Início" />
                <MonthField path={[...LIST, index, "end"]} label="Fim" openLabel="Sem data de fim" />
              </div>
              <Button variant="ghost" size="sm" onClick={() => remove(index)}>
                Remover formação {index + 1}
              </Button>
            </Item>
          ))}
        <Button data-add={LIST.join(".")} variant="outline" onClick={add}>
          Adicionar formação
        </Button>
      </div>
    </Section>
  );
}
