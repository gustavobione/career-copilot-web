import { useState } from "react";
import { useEditor, useSlice } from "@/components/profile-editor/editor-store";
import { FieldFrame, useValue } from "@/components/profile-editor/field";
import { Input } from "@/components/ui/input";

/**
 * The name of a skill, applied on leaving the field or with Enter: half typed, it could be
 * the name of another skill. Items and versions follow the new name.
 */
export function SkillNameField({ index }: { index: number }) {
  const { store } = useEditor();
  const path = ["skills", index, "name"];
  const [name = ""] = useValue<string>(path);
  const locked = useSlice((state) => state.phase !== "ready");
  /** What is in the box, and the name it was typed over. */
  const [typed, setTyped] = useState<{ text: string; over: string } | null>(null);
  const [refusal, setRefusal] = useState("");
  const [focused, setFocused] = useState(false);
  const pending = typed !== null && typed.over === name;

  function apply() {
    // While locked nothing changes: what was typed stays in the box.
    if (!pending || store.get().phase !== "ready") return;
    const next = typed.text.trim();
    const { skills } = store.get().draft!.profile;
    const taken = skills.some((skill, i) => i !== index && skill.name.toLowerCase() === next.toLowerCase());
    setTyped(null);
    if (!next) setRefusal(`Preencha o nome. Continua “${name}”.`);
    else if (taken) setRefusal(`Já existe uma skill com esse nome. Continua “${name}”.`);
    else store.dispatch({ type: "renameSkill", index, name: next });
  }

  const message = pending && !focused && !locked ? "Nome ainda não aplicado: entre no campo e saia dele." : refusal;

  return (
    <FieldFrame path={path} label="Skill" message={message}>
      {(control) => (
        <Input
          {...control}
          value={pending ? typed.text : name}
          onChange={(event) => {
            setRefusal("");
            setTyped({ text: event.target.value, over: name });
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            apply();
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") apply();
          }}
        />
      )}
    </FieldFrame>
  );
}
