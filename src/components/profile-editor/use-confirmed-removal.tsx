import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ConfirmDialog } from "@/components/profile-editor/confirm-dialog";
import { useEditor, useSlice } from "@/components/profile-editor/editor-store";
import { valueAt, type ListPath } from "@/components/profile-editor/paths";
import { useRemoval } from "@/components/profile-editor/section";

type Listed = { id: string };
type Question = { title: string; description: string };

/** Whether the owner would lose anything: an id alone is not content. */
function hasContent(value: unknown): boolean {
  if (typeof value === "string") return value !== "";
  if (Array.isArray(value)) return value.length > 0;
  if (!value || typeof value !== "object") return false;
  return Object.entries(value).some(([key, child]) => key !== "id" && hasContent(child));
}

/**
 * `useRemoval` for what is too much to lose by mistake: an item with content is asked
 * about first. `dialog` goes anywhere in the section; `question` words it.
 */
export function useConfirmedRemoval<T extends Listed>(
  list: ListPath,
  question: (item: T, index: number) => Question,
) {
  const { store } = useEditor();
  const { ref, remove } = useRemoval(list);
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState({ id: "", title: "", description: "" });
  const confirmed = useRef(false);
  const items = () => (valueAt(store.get().draft?.profile, list) ?? []) as T[];
  const there = useSlice((state) =>
    ((valueAt(state.draft?.profile, list) ?? []) as T[]).some((item) => item.id === asked.id),
  );
  const ready = useSlice((state) => state.phase === "ready");
  // Another draft took the item away, or nothing can change: the question has no answer left.
  if (open && (!there || !ready)) setOpen(false);
  // The screen is kept while hidden: it must not come back with the question open.
  useLayoutEffect(() => () => setOpen(false), []);

  function ask(index: number) {
    const item = items()[index];
    if (!hasContent(item)) return remove(index);
    confirmed.current = false;
    setAsked({ id: item.id, ...question(item, index) });
    setOpen(true);
  }

  function confirm() {
    const index = items().findIndex((item) => item.id === asked.id);
    confirmed.current = true;
    flushSync(() => setOpen(false));
    remove(index);
  }

  const dialog = (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      title={asked.title}
      description={asked.description}
      action="Remover"
      onConfirm={confirm}
      // After a removal the focus is already where it goes: the button that asked is gone.
      finalFocus={() => !confirmed.current}
    />
  );

  return { ref, ask, dialog };
}
