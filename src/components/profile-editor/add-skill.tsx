import { useId, useState } from "react";
import { useEditor } from "@/components/profile-editor/editor-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** A skill is added with its name: blank or repeated, it could not be told from another. */
export function AddSkill() {
  const { store } = useEditor();
  const [text, setText] = useState("");
  const [refusal, setRefusal] = useState("");
  const id = useId();

  function add() {
    const name = text.trim();
    const skills = store.get().draft?.profile.skills ?? [];
    if (!name) return setRefusal("Preencha o nome.");
    if (skills.some((skill) => skill.name.toLowerCase() === name.toLowerCase())) {
      return setRefusal("Já existe uma skill com esse nome.");
    }
    const item = { name, translations: { en: { name: "" } }, category: "", level: "", aliases: [] };
    store.dispatch({ type: "add", list: ["skills"], item });
    setText("");
  }

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-medium">
        Nova skill
      </label>
      <div className="flex flex-wrap gap-2">
        <Input
          id={id}
          className="w-48 flex-1"
          value={text}
          aria-invalid={refusal ? true : undefined}
          aria-describedby={refusal ? `${id}-error` : undefined}
          onChange={(event) => {
            setText(event.target.value);
            setRefusal("");
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
        />
        <Button data-add="skills" variant="outline" onClick={add}>
          Adicionar skill
        </Button>
      </div>
      {refusal && (
        <p id={`${id}-error`} className="text-destructive">
          {refusal}
        </p>
      )}
    </div>
  );
}
