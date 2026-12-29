// Which notes are about which item of the draft.
import { valueAt, type Path } from "@/components/profile-editor/paths";
import type { ProfileDraft } from "@/lib/api/browser";

type SpokenLanguage = ProfileDraft["profile"]["languages"][number];

/** A language has no id: its notes point at its name. */
export function languageKey({ name, translations }: SpokenLanguage) {
  return name || translations.en.name;
}

/** What `notes[].itemId` holds for each item that can have notes. */
const NOTE_KEYS: Record<string, (item: never) => string> = {
  experiences: (item: { id: string }) => item.id,
  projects: (item: { id: string }) => item.id,
  bullets: (item: { id: string }) => item.id,
  education: (item: { id: string }) => item.id,
  variants: (item: { id: string }) => item.id,
  skills: (item: { name: string }) => item.name,
  languages: languageKey,
};

/**
 * The fields a note of each kind of item can be about. Ids of different kinds can be the
 * same (a second experience "nimbus-2" and the item "nimbus-2"): the field tells them apart.
 */
const NOTE_FIELDS: Record<string, string[]> = {
  experiences: ["company", "role", "contract", "start", "end", "context", "translations.en.role", "translations.en.context"],
  projects: ["name", "url", "description", "translations.en.description"],
  bullets: ["text", "translations.en.text"],
  education: ["institution", "course", "kind", "start", "end", "status", "translations.en.course"],
  variants: ["name", "lang", "headline", "summary", "sourceDocUrl"],
  skills: ["name", "category", "level", "aliases", "translations.en.name"],
  languages: ["name", "level", "translations.en.name", "translations.en.level"],
};

/** The item and field a note about this path points at; `null` when there are no notes there. */
export function noteTarget(draft: ProfileDraft, path: Path) {
  for (let end = path.length - 1; end > 0; end--) {
    const list = path[end - 1];
    if (typeof path[end] !== "number" || typeof list !== "string" || !(list in NOTE_KEYS)) continue;
    const item = valueAt(draft.profile, path.slice(0, end + 1));
    if (!item || typeof item !== "object") return null;
    return { itemId: NOTE_KEYS[list](item as never), field: path.slice(end + 1).join(".") };
  }
  return null;
}

/** The notes without those of the removed items, each given by its list and key. */
export function dropNotes(notes: ProfileDraft["notes"], gone: [list: string, key: string][]) {
  const next = notes.filter(
    (note) => !gone.some(([list, key]) => note.itemId === key && NOTE_FIELDS[list].includes(note.field)),
  );
  return next.length === notes.length ? notes : next;
}

/**
 * How many notes an item has in `part` (or anywhere), counting those of its own items:
 * what a closed card or block says.
 */
export function countNotes(draft: ProfileDraft, path: Path, part = ""): number {
  const list = String(path.at(-2));
  const item = valueAt(draft.profile, path) as { bullets?: unknown[] } | undefined;
  if (!item) return 0;
  const key = NOTE_KEYS[list](item as never);
  const own = draft.notes.filter(
    (note) =>
      note.itemId === key &&
      NOTE_FIELDS[list].includes(note.field) &&
      (!part || note.field === part || note.field.startsWith(`${part}.`)),
  ).length;
  if (part) return own;
  return (item.bullets ?? []).reduce<number>(
    (total, _, index) => total + countNotes(draft, [...path, "bullets", index]),
    own,
  );
}
