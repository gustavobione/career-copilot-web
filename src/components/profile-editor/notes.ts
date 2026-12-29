// Which notes are about which item of the draft.
import { valueAt, type Path } from "@/components/profile-editor/paths";
import type { ProfileDraft } from "@/lib/api/browser";

type SpokenLanguage = ProfileDraft["profile"]["languages"][number];

/** A language has no id: its notes point at its name. */
export function languageKey({ name, translations }: SpokenLanguage) {
  return name || translations.en.name;
}

type Note = ProfileDraft["notes"][number];
/** The list of an item and what names it there: ids and names repeat between lists. */
export type NoteOwner = Pick<Note, "list" | "itemId">;

/** What `notes[].itemId` holds for each item that can have notes. */
const NOTE_KEYS: Record<Note["list"], (item: never) => string> = {
  experiences: (item: { id: string }) => item.id,
  projects: (item: { id: string }) => item.id,
  bullets: (item: { id: string }) => item.id,
  education: (item: { id: string }) => item.id,
  variants: (item: { id: string }) => item.id,
  skills: (item: { name: string }) => item.name,
  languages: languageKey,
};

const isList = (key: unknown): key is Note["list"] => typeof key === "string" && Object.hasOwn(NOTE_KEYS, key);

export const isOf = (note: Note, { list, itemId }: NoteOwner) => note.list === list && note.itemId === itemId;

/** The item and field a note about this path points at; `null` when there are no notes there. */
export function noteTarget(draft: ProfileDraft, path: Path) {
  for (let end = path.length - 1; end > 0; end--) {
    const list = path[end - 1];
    if (typeof path[end] !== "number" || !isList(list)) continue;
    const item = valueAt(draft.profile, path.slice(0, end + 1));
    if (!item || typeof item !== "object") return null;
    return { list, itemId: NOTE_KEYS[list](item as never), field: path.slice(end + 1).join(".") };
  }
  return null;
}

/** The notes without those of the removed items. */
export function dropNotes(notes: ProfileDraft["notes"], gone: NoteOwner[]) {
  const next = notes.filter((note) => !gone.some((owner) => isOf(note, owner)));
  return next.length === notes.length ? notes : next;
}

/**
 * How many notes an item has in `part` (or anywhere), counting those of its own items:
 * what a closed card or block says.
 */
export function countNotes(draft: ProfileDraft, path: Path, part = ""): number {
  const list = path.at(-2);
  if (!isList(list)) return 0;
  const item = valueAt(draft.profile, path) as { bullets?: unknown[] } | undefined;
  if (!item) return 0;
  const owner = { list, itemId: NOTE_KEYS[list](item as never) };
  const own = draft.notes.filter(
    (note) => isOf(note, owner) && (!part || note.field === part || note.field.startsWith(`${part}.`)),
  ).length;
  if (part) return own;
  return (item.bullets ?? []).reduce<number>(
    (total, _, index) => total + countNotes(draft, [...path, "bullets", index]),
    own,
  );
}
