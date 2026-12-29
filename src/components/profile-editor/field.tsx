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

/** The notes of a path, as text so that the slice only changes when they do. */
function notesAt({ draft }: EditorState, path: Path) {
  const target = draft && noteTarget(draft, path);
  const notes = target
    ? draft.notes.filter((note) => note.itemId === target.itemId && note.field === target.field)
    : [];
  return JSON.stringify(notes.map(({ id, message }) => [id, message]));
}

export type ControlProps = {
  id: string;
  /** Ties the control to the issues of the server, to jump to it. */
  "data-path": string;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
  className: string;
};

/** A label, the control, what is pending in it and the notes to check. */
export function FieldFrame({
  path,
  label,
  message,
  children,
}: {
  path: Path;
  label: ReactNode;
  /** Said instead of the server's issue. */
  message?: string;
  children: (control: ControlProps) => ReactNode;
}) {
  const { store, idPrefix } = useEditor();
  const key = path.join(".");
  const id = `${idPrefix}-${key}`;
  const issue = useSlice((state) => state.issues.find((other) => other.path === key)?.message);
  const notes: [string, string][] = JSON.parse(useSlice((state) => notesAt(state, path)));
  const error = message || issue;
  const describedBy = [error && `${id}-error`, ...notes.map(([note]) => `${id}-${note}`)]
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
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy || undefined,
        // Below the fixed bar, when the focus scrolls to it.
        className: "scroll-mt-40",
      })}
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
      {({ className, ...control }) => (
        <NativeSelect
          {...control}
          className={`w-full ${className}`}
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

/** An "AAAA-MM" date; with `openLabel`, a box for the `null` of "no end". */
export function MonthField({ path, label, openLabel }: { path: Path; label: string; openLabel?: string }) {
  const [value, set] = useValue<string | null>(path);
  const open = value === null;
  const yearOnly = /^\d{4}$/.test(value ?? "");
  return (
    <FieldFrame
      path={path}
      label={label}
      message={yearOnly ? `O CV só traz o ano (${value}). Escolha o mês.` : undefined}
    >
      {(control) => (
        <>
          <Input
            // With the box checked, what is pending is the box: this cannot take the focus.
            {...(open ? { "aria-label": label } : control)}
            type="month"
            value={open || yearOnly ? "" : (value ?? "")}
            disabled={open}
            onChange={(event) => set(event.target.value)}
          />
          {openLabel && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                {...(open ? { ...control, id: undefined } : {})}
                className="size-4 scroll-mt-40 accent-primary"
                checked={open}
                onChange={(event) => set(event.target.checked ? null : "")}
              />
              {openLabel}
            </label>
          )}
        </>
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
