// The pending things and notes that have no field on the screen, written out on top.
import { useLayoutEffect, useRef, useState, type Ref } from "react";
import { flushSync } from "react-dom";
import { describeIssue, describeNote } from "@/app/perfil/editar/describe-issue";
import { covers, fieldsIn } from "@/app/perfil/editar/form-parts";
import { useEditor, useSlice } from "@/components/profile-editor/editor-store";
import { ownsPath } from "@/components/profile-editor/issues";
import { noteTarget, type NoteOwner } from "@/components/profile-editor/notes";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ProfileDraft } from "@/lib/api/browser";

type Line = { key: string; text: string; note?: string };

/** The notes that some field on the screen shows. */
function shownNotes(draft: ProfileDraft, fields: HTMLElement[]) {
  const byItem = new Map<string, ProfileDraft["notes"]>();
  const key = ({ list, itemId }: NoteOwner) => `${list} ${itemId}`;
  for (const note of draft.notes) byItem.set(key(note), [...(byItem.get(key(note)) ?? []), note]);
  const shown = new Set<string>();
  if (byItem.size === 0) return shown;
  for (const field of fields) {
    const path = field.dataset.path!.split(".").map((key) => (/^\d+$/.test(key) ? Number(key) : key));
    const target = noteTarget(draft, path);
    for (const note of (target && byItem.get(key(target))) ?? []) {
      if (ownsPath(target!.field, note.field, field.dataset.list !== undefined)) shown.add(note.id);
    }
  }
  return shown;
}

export function Unlisted({ ref }: { ref: Ref<HTMLUListElement> }) {
  const { store } = useEditor();
  const issues = useSlice((state) => state.issues);
  const notes = useSlice((state) => state.draft?.notes);
  const gone = useSlice((state) => state.phase === "gone");
  const locked = useSlice((state) => state.phase !== "ready");
  const [lines, setLines] = useState<Line[]>([]);
  // The parent's own ref is not set yet when this effect first runs; a child's is.
  const anchorRef = useRef<HTMLSpanElement>(null);

  // What has no field is only known once the fields are on the screen.
  useLayoutEffect(() => {
    const { draft } = store.get();
    if (!draft) return;
    const fields = fieldsIn(anchorRef.current!.parentElement!);
    const shown = shownNotes(draft, fields);
    const next: Line[] = [
      ...issues
        .filter((issue) => !fields.some((field) => covers(field, issue.path)))
        .map((issue) => ({ key: issue.path, text: describeIssue(issue, draft.profile) })),
      ...draft.notes
        .filter((note) => !shown.has(note.id))
        .map((note) => ({ key: `note ${note.id}`, text: describeNote(note, draft.profile), note: note.id })),
    ];
    setLines((last) => (JSON.stringify(last) === JSON.stringify(next) ? last : next));
  }, [issues, notes, store]);

  /** The button goes away with the note: to the next one, or to the first field. */
  function dismiss(id: string, button: HTMLElement) {
    const root = anchorRef.current!.parentElement!;
    const all = [...button.closest("ul")!.querySelectorAll("button")];
    const at = all.indexOf(button as HTMLButtonElement);
    flushSync(() => store.dispatch({ type: "dismissNote", id }));
    const left = root.querySelectorAll<HTMLElement>("[data-unlisted] button");
    (left[at] ?? left[at - 1] ?? fieldsIn(root)[0])?.focus();
  }

  const alert = (
    <Alert role="note">
      <AlertDescription>
        <ul
          ref={ref}
          tabIndex={-1}
          data-unlisted
          aria-label="Pendências sem campo nesta tela"
          className="list-disc space-y-1 pl-5 wrap-anywhere"
        >
          {lines.map(({ key, text, note }) => (
            <li key={key}>
              {text}
              {note && (
                <Button
                  size="xs"
                  variant="outline"
                  className="ml-2"
                  disabled={locked}
                  onClick={(event) => dismiss(note, event.currentTarget)}
                >
                  Está certo
                </Button>
              )}
            </li>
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
