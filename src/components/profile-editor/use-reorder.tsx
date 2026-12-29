import { useState } from "react";
import { flushSync } from "react-dom";
import { useEditor } from "@/components/profile-editor/editor-store";
import { valueAt, type ListPath } from "@/components/profile-editor/paths";
import { Button } from "@/components/ui/button";

/**
 * Moving inside a list by button, without losing the focus. Each row is marked `data-item`
 * and holds `MoveButtons`; `announcement` goes anywhere in the list, always rendered.
 */
export function useReorder(list: ListPath, moved: string) {
  const { store } = useEditor();
  const [said, setSaid] = useState("");

  /** `places` are the positions of the group, when the list is shown in groups: it moves inside it. */
  function move(at: number, by: -1 | 1, button: HTMLElement, places?: number[]) {
    const length = () => (valueAt(store.get().draft?.profile, list) as unknown[]).length;
    const index = places ? places[at] : at;
    const other = places ? places[at + by] : at + by;
    const row = button.closest<HTMLElement>("[data-item]")!;
    flushSync(() => store.dispatch({ type: "move", list, index, by: other - index }));
    const same = row.querySelector<HTMLButtonElement>(`[data-move="${by}"]`);
    // At the end of the list, the button that moved it there is off.
    (same?.disabled ? row.querySelector<HTMLButtonElement>(`[data-move="${-by}"]`) : same)?.focus();
    setSaid(`${moved} para a posição ${at + by + 1} de ${places?.length ?? length()}.`);
  }

  const announcement = (
    <p role="status" className="sr-only">
      {said}
    </p>
  );
  return { move, announcement };
}

export function MoveButtons({
  name,
  index,
  total,
  describedBy,
  onMove,
}: {
  /** What moves, for the accessible name: "item 2". */
  name: string;
  index: number;
  total: number;
  describedBy?: string;
  onMove: (by: -1 | 1, button: HTMLElement) => void;
}) {
  return (
    <>
      {([-1, 1] as const).map((by) => (
        <Button
          key={by}
          data-move={by}
          variant="outline"
          size="sm"
          disabled={by === -1 ? index === 0 : index === total - 1}
          aria-label={`${by === -1 ? "Subir" : "Descer"} ${name}`}
          aria-describedby={describedBy}
          onClick={(event) => onMove(by, event.currentTarget)}
        >
          {by === -1 ? "Subir" : "Descer"}
        </Button>
      ))}
    </>
  );
}
