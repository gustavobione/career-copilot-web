import { useState } from "react";
import { X } from "lucide-react";
import type { ListPath } from "@/components/profile-editor/draft-state";
import { useEditor } from "@/components/profile-editor/editor-store";
import { FieldFrame, useValue } from "@/components/profile-editor/field";
import { useRemoval } from "@/components/profile-editor/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** A list of short texts: typed in, added one by one, never blank or repeated. */
export function TextList({
  path,
  label,
  addLabel,
}: {
  path: ListPath;
  label: string;
  addLabel: string;
}) {
  const { store } = useEditor();
  const [items = []] = useValue<string[]>(path);
  const [text, setText] = useState("");
  const { ref, remove } = useRemoval(path);

  function add() {
    const item = text.trim();
    const repeated = items.some((other) => other.trim().toLowerCase() === item.toLowerCase());
    if (item && !repeated) store.dispatch({ type: "add", list: path, item });
    setText("");
  }

  return (
    <div ref={ref}>
      <FieldFrame path={path} label={label} list>
        {(control) => (
          <>
            <div className="flex flex-wrap gap-2">
              <Input
                {...control}
                className="w-48 flex-1"
                value={text}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    add();
                  }
                }}
              />
              <Button data-add={path.join(".")} variant="outline" onClick={add}>
                {addLabel}
              </Button>
            </div>
            {items.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {items.map((item, index) => (
                  <li
                    key={index}
                    data-item={path.join(".")}
                    className="flex max-w-full items-center gap-1 rounded-lg bg-muted py-1 pr-1 pl-2.5"
                  >
                    <span className="min-w-0 wrap-anywhere">{item}</span>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`Remover ${item}`}
                      onClick={() => remove(index)}
                    >
                      <X aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </FieldFrame>
    </div>
  );
}
