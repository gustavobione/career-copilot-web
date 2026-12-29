import type { ComponentProps, ReactNode } from "react";
import { noteTarget, valueAt, type Path } from "@/components/profile-editor/draft-state";
import { useEditor, useSlice, type EditorState } from "@/components/profile-editor/editor-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

/** What a field of the draft holds, and how to change it. */
export function useValue<T>(path: Path) {
  const { store } = useEditor();
  const value = useSlice((state) => valueAt(state.draft?.profile, path)) as T;
  return [value, (next: T) => store.dispatch({ type: "set", path, value: next })] as const;
}

/** A list is one field: what is about one of its positions is about it. */
function belongs(path: string, field: string, list: boolean) {
  return path === field || (list && path.startsWith(`${field}.`));
}

/** What the server says is pending in a field, as one text. */
function issueAt({ issues }: EditorState, path: string, list: boolean) {
  const own = issues.filter((issue) => belongs(issue.path, path, list));
  return [...new Set(own.map((issue) => issue.message))].join(" ");
}

/** The notes of a path, as text so that the slice only changes when they do. */
function notesAt({ draft }: EditorState, path: Path, list: boolean) {
  const target = draft && noteTarget(draft, path);
  const notes = target
    ? draft.notes.filter(
        (note) => note.itemId === target.itemId && belongs(note.field, target.field, list),
      )
    : [];
  return JSON.stringify(notes.map(({ id, message }) => [id, message]));
}

export type ControlProps = {
  id: string;
  /** Ties the control to the issues of the server, to jump to it. */
  "data-path": string;
  /** The field holds a list, and answers for its positions too. */
  "data-list": true | undefined;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
};

/** A label, the control, what is pending in it and the notes to check. */
export function FieldFrame({
  path,
  label,
  message,
  hint,
  list = false,
  children,
}: {
  path: Path;
  label?: ReactNode;
  /** Said instead of the server's issue. */
  message?: string;
  /** How to fill it in. */
  hint?: string;
  list?: boolean;
  children: (control: ControlProps) => ReactNode;
}) {
  const { store, idPrefix } = useEditor();
  const key = path.join(".");
  const id = `${idPrefix}-${key}`;
  const issue = useSlice((state) => issueAt(state, key, list));
  const notes: [string, string][] = JSON.parse(useSlice((state) => notesAt(state, path, list)));
  const error = message || issue;
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`, ...notes.map(([note]) => `${id}-${note}`)]
    .filter(Boolean)
    .join(" ");

  return (
    <div data-frame className="min-w-0 space-y-1.5">
      {label && (
        <label htmlFor={id} className="block font-medium">
          {label}
        </label>
      )}
      {children({
        id,
        "data-path": key,
        "data-list": list || undefined,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy || undefined,
      })}
      {hint && (
        <p id={`${id}-hint`} className="text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-destructive">
          {error}
        </p>
      )}
      {notes.map(([note, text]) => (
        <div
          key={note}
          id={`${id}-${note}`}
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-2.5 py-1.5"
        >
          <p className="min-w-0 wrap-anywhere">{text}</p>
          <Button
            size="xs"
            variant="outline"
            onClick={(event) => {
              // The button goes away with the note.
              event.currentTarget.closest("[data-frame]")?.querySelector<HTMLElement>("[data-path]")?.focus();
              store.dispatch({ type: "dismissNote", id: note });
            }}
          >
            Está certo
          </Button>
        </div>
      ))}
    </div>
  );
}

/** A text of the draft. */
export function Field({
  path,
  label,
  ...input
}: { path: Path; label: ReactNode } & ComponentProps<typeof Input>) {
  const [value, set] = useValue<string>(path);
  return (
    <FieldFrame path={path} label={label}>
      {(control) => (
        <Input {...input} {...control} value={value ?? ""} onChange={(event) => set(event.target.value)} />
      )}
    </FieldFrame>
  );
}

/** A choice of an enum, '' while not chosen. */
export function SelectField({
  path,
  label,
  options,
}: {
  path: Path;
  label: ReactNode;
  options: Record<string, string>;
}) {
  const [value, set] = useValue<string>(path);
  return (
    <FieldFrame path={path} label={label}>
      {(control) => (
        <NativeSelect
          {...control}
          className="w-full"
          value={value ?? ""}
          onChange={(event) => set(event.target.value)}
        >
          <NativeSelectOption value="">Escolha…</NativeSelectOption>
          {Object.entries(options).map(([option, text]) => (
            <NativeSelectOption key={option} value={option}>
              {text}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
    </FieldFrame>
  );
}

/** A whole number, `null` when empty. */
export function NumberField({ path, label }: { path: Path; label: string }) {
  const [value, set] = useValue<number | null>(path);
  return (
    <FieldFrame path={path} label={label}>
      {(control) => (
        <Input
          {...control}
          inputMode="numeric"
          // Longer numbers would not be whole numbers any more.
          maxLength={12}
          value={value ?? ""}
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, "").slice(0, 12);
            set(digits ? Number(digits) : null);
          }}
        />
      )}
    </FieldFrame>
  );
}
