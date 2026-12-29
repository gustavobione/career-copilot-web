// The parts of the form that follow the state, so that the rest of it does not have to.
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { useSlice } from "@/components/profile-editor/editor-store";
import { ownsPath } from "@/components/profile-editor/issues";
import { Alert, AlertDescription } from "@/components/ui/alert";

/** Whether a path of an issue is this field's: a list also takes those of its positions. */
export function covers(field: HTMLElement, path: string) {
  return ownsPath(field.dataset.path!, path, field.dataset.list !== undefined);
}

export const fieldsIn = (form: HTMLElement) => [...form.querySelectorAll<HTMLElement>("[data-path]")];

/** Puts a field on the screen: the filter that hides it off, the blocks around it open. */
export function reveal(form: HTMLElement, field: HTMLElement) {
  if (field.closest("[hidden]")) {
    flushSync(() => form.querySelector<HTMLInputElement>("input[data-filter]:checked")?.click());
  }
  for (let node = field.closest("details"); node; node = node.parentElement?.closest("details") ?? null) {
    if (node.open) continue;
    node.open = true;
    // The browser tells it later, and what mounts on opening would push the target away
    // after the scroll: told now, it is there first.
    flushSync(() => node.dispatchEvent(new Event("toggle")));
  }
}

export function GoneNotice() {
  if (!useSlice((state) => state.phase === "gone")) return null;
  return (
    // On top, wherever the owner was typing.
    <Alert variant="destructive" className="sticky top-0 z-10">
      <AlertDescription>
        <p>Este rascunho não existe mais: ele foi salvo ou descartado.</p>
        <p>
          <Link href="/perfil">Ir para o perfil</Link>
        </p>
      </AlertDescription>
    </Alert>
  );
}

/** Blocks every field at once while the draft cannot change. */
export function Lock({ children }: { children: ReactNode }) {
  const locked = useSlice((state) => state.phase !== "ready");
  return (
    <fieldset disabled={locked} className="min-w-0 space-y-4">
      {children}
    </fieldset>
  );
}
