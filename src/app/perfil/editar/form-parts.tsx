// The parts of the form that follow the state, so that the rest of it does not have to.
import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { describeIssue } from "@/app/perfil/editar/describe-issue";
import { useEditor, useSlice } from "@/components/profile-editor/editor-store";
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
    node.open = true;
  }
}

/** The pending things that have no field on the screen, written out. */
export function Unlisted({ ref }: { ref: Ref<HTMLUListElement> }) {
  const { store } = useEditor();
  const issues = useSlice((state) => state.issues);
  const gone = useSlice((state) => state.phase === "gone");
  const [lines, setLines] = useState<[string, string][]>([]);
  // The parent's own ref is not set yet when this effect first runs; a child's is.
  const anchorRef = useRef<HTMLSpanElement>(null);

  // Which issues have no field is only known once the fields are on the screen.
  useLayoutEffect(() => {
    const fields = fieldsIn(anchorRef.current!.parentElement!);
    const next = issues
      .filter((issue) => !fields.some((field) => covers(field, issue.path)))
      .map((issue): [string, string] => [issue.path, describeIssue(issue, store.get().draft!.profile)]);
    setLines((last) => (JSON.stringify(last) === JSON.stringify(next) ? last : next));
  }, [issues, store]);

  const alert = (
    <Alert role="note">
      <AlertDescription>
        <ul
          ref={ref}
          tabIndex={-1}
          aria-label="Pendências sem campo nesta tela"
          className="list-disc space-y-1 pl-5 wrap-anywhere"
        >
          {lines.map(([path, text]) => (
            <li key={path}>{text}</li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
  return (
    <>
      <span ref={anchorRef} hidden />
      {lines.length > 0 && !gone && alert}
    </>
  );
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
