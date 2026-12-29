import { useRef, type ReactNode } from "react";
import { flushSync } from "react-dom";
import type { ListPath } from "@/components/profile-editor/draft-state";
import { useEditor } from "@/components/profile-editor/editor-store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

export function Item({ list, legend, children }: { list: ListPath; legend: string; children: ReactNode }) {
  return (
    <fieldset data-item={list.join(".")} className="min-w-0 space-y-3 rounded-lg p-3 ring-1 ring-foreground/10">
      <legend className="px-1 font-medium">{legend}</legend>
      {children}
    </fieldset>
  );
}

/**
 * Removing from a list without losing the keyboard focus. `ref` goes around the list and
 * its add button, marked `data-add`; each item is marked `data-item`, as `Item` does.
 */
export function useRemoval(list: ListPath) {
  const { store } = useEditor();
  const ref = useRef<HTMLDivElement>(null);
  function remove(index: number) {
    flushSync(() => store.dispatch({ type: "remove", list, index }));
    const next = ref.current?.querySelectorAll(`[data-item="${list.join(".")}"]`)[index];
    const target = next
      ? next.querySelector<HTMLElement>("input, select, textarea, button")
      : ref.current?.querySelector<HTMLElement>("[data-add]");
    target?.focus();
  }
  return { ref, remove };
}
