import { flushSync } from "react-dom";
import { BulletSkills } from "@/components/profile-editor/bullet-skills";
import { newId } from "@/components/profile-editor/draft-state";
import { useEditor, useSlice } from "@/components/profile-editor/editor-store";
import { EnglishLabel } from "@/components/profile-editor/english-label";
import { FieldFrame } from "@/components/profile-editor/field";
import { valueAt, type ListPath } from "@/components/profile-editor/paths";
import { Item, useRemoval } from "@/components/profile-editor/section";
import { TextareaField } from "@/components/profile-editor/textarea-field";
import { TranslationFields } from "@/components/profile-editor/translation-fields";
import { MoveButtons, useReorder } from "@/components/profile-editor/use-reorder";
import { Button } from "@/components/ui/button";

/** The items of an experience or a project: `["experiences", 0, "bullets"]`. */
export function BulletsEditor({ path }: { path: ListPath }) {
  const { store } = useEditor();
  const ids = useSlice((state) =>
    ((valueAt(state.draft?.profile, path) ?? []) as { id: string }[]).map((item) => item.id).join(" "),
  )
    .split(" ")
    .filter(Boolean);
  const { ref, remove } = useRemoval(path);
  const { move, announcement } = useReorder(path, "Item movido");
  const key = path.join(".");

  function add() {
    const { draft } = store.get();
    if (!draft) return;
    const parent = valueAt(draft.profile, path.slice(0, -1)) as { id: string };
    const item = { id: newId(draft, parent.id), text: "", translations: { en: { text: "" } }, skills: [] };
    flushSync(() => store.dispatch({ type: "add", list: path, item }));
    [...ref.current!.querySelectorAll(`[data-item="${key}"]`)].at(-1)?.querySelector("textarea")?.focus();
  }

  return (
    <div ref={ref} className="space-y-3">
      <h3 className="font-medium">Itens</h3>
      {ids.map((id, index) => {
        const item = [...path, index];
        return (
          <Item key={id} list={path} legend={`Item ${index + 1}`}>
            <TextareaField path={[...item, "text"]} label="Texto" />
            <BulletSkills path={[...item, "skills"]} />
            <TranslationFields item={item}>
              <TextareaField
                path={[...item, "translations", "en", "text"]}
                label={<EnglishLabel of="Texto" />}
                lang="en"
              />
            </TranslationFields>
            <div className="flex flex-wrap gap-2">
              <MoveButtons
                name={`item ${index + 1}`}
                index={index}
                total={ids.length}
                onMove={(by, button) => move(index, by, button)}
              />
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Remover item ${index + 1}`}
                onClick={() => remove(index)}
              >
                Remover item
              </Button>
            </div>
          </Item>
        );
      })}
      {announcement}
      <FieldFrame path={path} list>
        {(control) => (
          <Button {...control} data-add={key} variant="outline" onClick={add}>
            Adicionar item
          </Button>
        )}
      </FieldFrame>
      <p className="text-muted-foreground">Quais itens entram em cada CV, e em que ordem, você escolhe em Versões de CV.</p>
    </div>
  );
}
