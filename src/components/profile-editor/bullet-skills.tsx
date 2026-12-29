import { useState } from "react";
import { X } from "lucide-react";
import { useEditor, useSlice } from "@/components/profile-editor/editor-store";
import { FieldFrame, useValue } from "@/components/profile-editor/field";
import type { ListPath } from "@/components/profile-editor/paths";
import { useRemoval } from "@/components/profile-editor/section";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

/** The skills an item shows: names to take away, and a choice of those still out. */
export function BulletSkills({ path }: { path: ListPath }) {
  const { store } = useEditor();
  const [linked = []] = useValue<string[]>(path);
  // As one text, so that it only changes when the names do.
  const names = useSlice((state) => state.draft?.profile.skills.map((skill) => skill.name).join("\n") ?? "");
  const [chosen, setChosen] = useState("");
  const { ref, remove } = useRemoval(path);
  const free = names.split("\n").filter((name) => name && !linked.includes(name));
  const value = free.includes(chosen) ? chosen : "";

  function link() {
    if (value) store.dispatch({ type: "add", list: path, item: value });
    setChosen("");
  }

  return (
    <div ref={ref}>
      <FieldFrame path={path} label="Skills ligadas" list>
        {(control) => (
          <>
            {linked.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {linked.map((name, index) => (
                  <li
                    key={name}
                    data-item={path.join(".")}
                    className="flex max-w-full items-center gap-1 rounded-lg bg-muted py-1 pr-1 pl-2.5"
                  >
                    <span className="min-w-0 wrap-anywhere">{name}</span>
                    <Button variant="ghost" size="icon-xs" aria-label={`Desligar ${name}`} onClick={() => remove(index)}>
                      <X aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <NativeSelect {...control} value={value} onChange={(event) => setChosen(event.target.value)}>
                <NativeSelectOption value="">Escolha…</NativeSelectOption>
                {free.map((name) => (
                  <NativeSelectOption key={name} value={name}>
                    {name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <Button data-add={path.join(".")} variant="outline" onClick={link}>
                Ligar
              </Button>
            </div>
          </>
        )}
      </FieldFrame>
    </div>
  );
}
