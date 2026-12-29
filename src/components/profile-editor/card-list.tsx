import { type ReactNode, type RefObject } from "react";
import { flushSync } from "react-dom";
import { newId } from "@/components/profile-editor/draft-state";
import { useEditor, useSlice } from "@/components/profile-editor/editor-store";
import { valueAt, type ListPath } from "@/components/profile-editor/paths";
import { Button } from "@/components/ui/button";

/** The ids of a list, rendering again only when they change. */
export function useIds(list: ListPath) {
  return useSlice((state) =>
    ((valueAt(state.draft?.profile, list) ?? []) as { id: string }[]).map((item) => item.id).join(" "),
  )
    .split(" ")
    .filter(Boolean);
}

/**
 * Adds a card, open and with the focus in its first field. `ref` goes around the cards.
 * `empty` makes the new item from its id.
 */
export function AddCard({
  list,
  cards,
  prefix,
  empty,
  children,
}: {
  list: ListPath;
  cards: RefObject<HTMLDivElement | null>;
  prefix: string;
  empty: (id: string) => unknown;
  children: ReactNode;
}) {
  const { store } = useEditor();

  function add() {
    const { draft } = store.get();
    if (!draft) return;
    flushSync(() => store.dispatch({ type: "add", list, item: empty(newId(draft, prefix)) }));
    const added = [...cards.current!.querySelectorAll<HTMLDetailsElement>(`[data-item="${list.join(".")}"]`)].at(-1);
    if (!added) return;
    added.open = true;
    added.querySelector<HTMLElement>("input, select, textarea")?.focus();
  }

  return (
    <Button data-add={list.join(".")} variant="outline" onClick={add}>
      {children}
    </Button>
  );
}
