import { useId, useRef, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useEditor } from "@/components/profile-editor/editor-store";
import { useValue } from "@/components/profile-editor/field";
import type { ListPath } from "@/components/profile-editor/paths";
import { MoveButtons, useReorder } from "@/components/profile-editor/use-reorder";
import { Button } from "@/components/ui/button";

export type ChoiceGroup = { key: string; title: ReactNode; values: string[] };
/** A part of the chosen list shown together: the positions it holds, in order. */
export type ChosenGroup = { key: string; title?: ReactNode; positions: number[]; fixed?: boolean };

type ChoicesProps = {
  /** The chosen list of the version: `["variants", 0, "bulletIds"]`. */
  path: ListPath;
  label: string;
  /** Said after a move: "Item movido". */
  moved: string;
  /** Everything that can be chosen, grouped as what is out is shown. */
  groups: ChoiceGroup[];
  /** How what was chosen is grouped; without it, one list. `fixed` groups do not move. */
  arrange?: (chosen: string[]) => ChosenGroup[];
  /** What names a value in the buttons; without one, the row's text describes them. */
  nameOf: (value: string, index: number) => string | undefined;
  children: (value: string) => ReactNode;
};

/** What a version shows, in order, and what it leaves out. */
export function VariantChoices({ path, label, moved, groups, arrange, nameOf, children }: ChoicesProps) {
  const { store } = useEditor();
  const [chosen = []] = useValue<string[]>(path);
  const { move, announcement } = useReorder(path, moved);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const key = path.join(".");

  /** The buttons of a row go away with it: to the same one of the next row, or to the list. */
  function focus(action: "drop" | "put", index: number) {
    const next = ref.current!.querySelectorAll<HTMLElement>(`[data-action="${action}"]`)[index];
    (next ?? ref.current!.parentElement!.querySelector<HTMLElement>("[data-path]"))?.focus();
  }

  function drop(index: number, button: HTMLElement) {
    // The order on the screen, which is not the list's when it is shown in groups.
    const at = [...ref.current!.querySelectorAll('[data-action="drop"]')].indexOf(button);
    flushSync(() => store.dispatch({ type: "remove", list: path, index }));
    focus("drop", at);
  }

  function put(value: string, button: HTMLElement) {
    const at = [...ref.current!.querySelectorAll('[data-action="put"]')].indexOf(button);
    flushSync(() => store.dispatch({ type: "add", list: path, item: value }));
    focus("put", at);
  }

  const selected = new Set(chosen);
  const out = groups
    .map((group) => ({ ...group, values: group.values.filter((value) => !selected.has(value)) }))
    .filter((group) => group.values.length > 0);
  // A version read from elsewhere may repeat a value.
  const times = new Map<string, number>();
  const keys = chosen.map((value) => {
    times.set(value, (times.get(value) ?? 0) + 1);
    return `${value} ${times.get(value)}`;
  });
  const shown: ChosenGroup[] = arrange?.(chosen) ?? [{ key: "all", positions: chosen.map((_, index) => index) }];
  const row = "flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 ring-1 ring-foreground/10";

  return (
    <div ref={ref} className="space-y-2">
      <div role={arrange && "group"} aria-label={arrange && `${label} no CV`} className="space-y-2">
        <h4 id={`${id}-in`} className="text-muted-foreground">
          No CV
        </h4>
        {shown.map((group) => {
          const headingId = `${id}-in-${group.key}`;
          return (
            <div key={group.key} className="space-y-2">
              {group.title && (
                <h5 id={headingId} className="font-medium wrap-anywhere">
                  {group.title}
                </h5>
              )}
              <ol
                aria-label={group.title ? undefined : `${label} no CV`}
                aria-labelledby={group.title ? `${id}-in ${headingId}` : undefined}
                className="space-y-2"
              >
                {group.positions.map((index, at) => {
                  const value = chosen[index];
                  const name = nameOf(value, index);
                  const spoken = name ?? `item ${at + 1}`;
                  const textId = `${id}-row-${index}`;
                  const describedBy = name ? undefined : textId;
                  return (
                    <li key={keys[index]} data-item={key} className={row}>
                      <div id={textId} className="min-w-48 flex-1">
                        {children(value)}
                      </div>
                      {!group.fixed && (
                        <MoveButtons
                          name={spoken}
                          index={at}
                          total={group.positions.length}
                          describedBy={describedBy}
                          onMove={(by, button) => move(at, by, button, group.positions)}
                        />
                      )}
                      <Button
                        data-action="drop"
                        variant="ghost"
                        size="sm"
                        aria-label={`Tirar ${spoken}`}
                        aria-describedby={describedBy}
                        onClick={(event) => drop(index, event.currentTarget)}
                      >
                        Tirar
                      </Button>
                    </li>
                  );
                })}
              </ol>
            </div>
          );
        })}
      </div>
      {chosen.length === 0 && <p className="text-muted-foreground">Nada ainda.</p>}
      {announcement}
      <h4 className="text-muted-foreground">Fora do CV</h4>
      {out.length === 0 && <p className="text-muted-foreground">Tudo já está no CV.</p>}
      {out.map((group) => (
        <div key={group.key} className="space-y-2">
          <h5 id={`${id}-${group.key}`} className="font-medium wrap-anywhere">
            {group.title}
          </h5>
          <ul aria-labelledby={`${id}-${group.key}`} className="space-y-2">
            {group.values.map((value) => {
              const name = nameOf(value, -1);
              const textId = `${id}-out-${value}`;
              return (
                <li key={value} className={row}>
                  <div id={textId} className="min-w-48 flex-1">
                    {children(value)}
                  </div>
                  <Button
                    data-action="put"
                    variant="outline"
                    size="sm"
                    aria-label={name && `Colocar ${name}`}
                    aria-describedby={name ? undefined : textId}
                    onClick={(event) => put(value, event.currentTarget)}
                  >
                    Colocar
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
