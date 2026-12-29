import { useEditor, useSlice } from "@/components/profile-editor/editor-store";
import { EnglishLabel } from "@/components/profile-editor/english-label";
import { Field } from "@/components/profile-editor/field";
import { Item, Section, useRemoval } from "@/components/profile-editor/section";
import { Button } from "@/components/ui/button";

const LIST = ["languages"];

export function LanguagesSection() {
  const { store } = useEditor();
  const count = useSlice((state) => state.draft?.profile.languages.length ?? 0);
  const { ref, remove } = useRemoval(LIST);
  const add = () =>
    store.dispatch({
      type: "add",
      list: LIST,
      item: { name: "", level: "", translations: { en: { name: "", level: "" } } },
    });

  return (
    <Section title="Idiomas">
      <div ref={ref} className="space-y-3">
        {Array.from({ length: count }, (_, index) => (
          <Item key={index} list={LIST} legend={`Idioma ${index + 1}`}>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field path={[...LIST, index, "name"]} label="Idioma" />
              <Field
                path={[...LIST, index, "translations", "en", "name"]}
                label={<EnglishLabel of="Idioma" />}
                lang="en"
              />
              <Field path={[...LIST, index, "level"]} label="Nível" />
              <Field
                path={[...LIST, index, "translations", "en", "level"]}
                label={<EnglishLabel of="Nível" />}
                lang="en"
              />
            </div>
            <Button variant="ghost" size="sm" onClick={() => remove(index)}>
              Remover idioma {index + 1}
            </Button>
          </Item>
        ))}
        <Button data-add={LIST.join(".")} variant="outline" onClick={add}>
          Adicionar idioma
        </Button>
      </div>
    </Section>
  );
}
