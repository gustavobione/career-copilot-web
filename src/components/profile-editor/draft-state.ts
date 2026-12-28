import type { ProfileDraft } from "@/lib/api/browser";

type Profile = ProfileDraft["profile"];

/** Where something is, from `draft.profile`: `["education", 0, "course"]`. */
export type Path = (string | number)[];
export type ListPath = Path;

export type DraftAction =
  | { type: "set"; path: Path; value: unknown }
  | { type: "add"; list: ListPath; item: unknown }
  | { type: "remove"; list: ListPath; index: number }
  | { type: "move"; list: ListPath; index: number; by: -1 | 1 }
  /** Also updates the bullets and variants that name the skill. */
  | { type: "renameSkill"; index: number; name: string }
  | { type: "dismissNote"; id: string };

/** Changes the draft, sharing what did not change. What cannot be done returns it as it was. */
export function draftReducer(draft: ProfileDraft, action: DraftAction): ProfileDraft {
  switch (action.type) {
    case "set":
      return set(draft, action.path, action.value);
    case "add": {
      const list = valueAt(draft.profile, action.list);
      if (!Array.isArray(list)) return draft;
      return withProfile(draft, action.list, [...list, action.item]);
    }
    case "remove":
      return remove(draft, action.list, action.index);
    case "move": {
      const list = valueAt(draft.profile, action.list);
      const { index, by } = action;
      if (!Array.isArray(list) || !(index in list) || !(index + by in list)) return draft;
      const next = [...list];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return withProfile(draft, action.list, next);
    }
    case "renameSkill":
      return renameSkill(draft, action.index, action.name.trim());
    case "dismissNote": {
      const notes = draft.notes.filter((note) => note.id !== action.id);
      return notes.length === draft.notes.length ? draft : { ...draft, notes };
    }
  }
}

/** The value at a path, or `undefined` when there is no such path. */
export function valueAt(source: unknown, path: Path): unknown {
  return path.reduce<unknown>(
    (node, key) =>
      node !== null && typeof node === "object" && Object.hasOwn(node, key)
        ? (node as Record<string | number, unknown>)[key]
        : undefined,
    source,
  );
}

/** Copies only what is on the way to the path, which must exist. */
function setAt(node: unknown, [key, ...rest]: Path, value: unknown): unknown {
  if (key === undefined) return value;
  const copy = (Array.isArray(node) ? [...node] : { ...(node as object) }) as Record<
    string | number,
    unknown
  >;
  copy[key] = setAt(copy[key], rest, value);
  return copy;
}

function withProfile(draft: ProfileDraft, path: Path, value: unknown): ProfileDraft {
  return { ...draft, profile: setAt(draft.profile, path, value) as Profile };
}

function set(draft: ProfileDraft, path: Path, value: unknown) {
  const current = valueAt(draft.profile, path);
  if (current === undefined || Object.is(current, value)) return draft;
  const next = withProfile(draft, path, value);
  const [list, index] = path;
  return list === "languages" && typeof index === "number" ? moveLanguageNotes(draft, next, index) : next;
}

type SpokenLanguage = Profile["languages"][number];

/** A language has no id: its notes point at its name. */
function languageKey({ name, translations }: SpokenLanguage) {
  return name || translations.en.name;
}

function moveLanguageNotes(before: ProfileDraft, after: ProfileDraft, index: number) {
  const from = languageKey(before.profile.languages[index]);
  const to = languageKey(after.profile.languages[index]);
  // A name shared with another language, even while being typed, does not tell whose a note is.
  const shared = (key: string) =>
    before.profile.languages.some((other, i) => i !== index && languageKey(other) === key);
  if (from === to || shared(from) || shared(to)) return after;
  return renameNotes(after, from, to);
}

function renameNotes(draft: ProfileDraft, from: string, to: string): ProfileDraft {
  if (!draft.notes.some((note) => note.itemId === from)) return draft;
  return {
    ...draft,
    notes: draft.notes.map((note) => (note.itemId === from ? { ...note, itemId: to } : note)),
  };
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

/** Removes an item and whatever pointed at it: in variants, bullets, files and notes. */
function remove(draft: ProfileDraft, path: ListPath, index: number): ProfileDraft {
  const list = valueAt(draft.profile, path);
  if (!Array.isArray(list) || !(index in list)) return draft;
  const removed = list[index];
  let next = withProfile(
    draft,
    path,
    list.filter((_, i) => i !== index),
  );
  const top = path.length === 1 ? path[0] : undefined;
  const gone = new Set<string>();

  if (top === "experiences" || top === "projects") {
    const bulletIds = (removed as Profile["experiences"][number]).bullets.map((bullet) => bullet.id);
    next = dropFromVariants(next, "bulletIds", new Set(bulletIds));
    bulletIds.forEach((id) => gone.add(id));
    gone.add(removed.id);
  } else if (path.at(-1) === "bullets") {
    next = dropFromVariants(next, "bulletIds", new Set([removed.id]));
    gone.add(removed.id);
  } else if (top === "skills") {
    next = dropSkill(next, removed.name);
    gone.add(removed.name);
  } else if (top === "variants") {
    next = { ...next, files: next.files.filter((file) => file.variantId !== removed.id) };
    gone.add(removed.id);
  } else if (top === "education") {
    gone.add(removed.id);
  } else if (top === "languages") {
    const key = languageKey(removed);
    if (!next.profile.languages.some((other) => languageKey(other) === key)) gone.add(key);
  }

  const notes = next.notes.filter((note) => !gone.has(note.itemId));
  return notes.length === next.notes.length ? next : { ...next, notes };
}

/** The list with each item changed, or the same list when none did. */
function mapShared<T>(list: T[], change: (item: T) => T) {
  const next = list.map(change);
  return next.some((item, i) => item !== list[i]) ? next : list;
}

function dropFromVariants(
  draft: ProfileDraft,
  key: "bulletIds" | "skillNames",
  gone: Set<string>,
): ProfileDraft {
  const variants = mapShared(draft.profile.variants, (variant) =>
    variant[key].some((value) => gone.has(value))
      ? { ...variant, [key]: variant[key].filter((value) => !gone.has(value)) }
      : variant,
  );
  return withProfile(draft, ["variants"], variants);
}

/** Applies `change` to the skill names of every bullet. */
function mapBulletSkills(draft: ProfileDraft, change: (skills: string[]) => string[]): ProfileDraft {
  const items = <Item extends { bullets: Profile["experiences"][number]["bullets"] }>(list: Item[]) =>
    mapShared(list, (item) => {
      const bullets = mapShared(item.bullets, (bullet) => {
        const skills = change(bullet.skills);
        return skills === bullet.skills ? bullet : { ...bullet, skills };
      });
      return bullets === item.bullets ? item : { ...item, bullets };
    });
  const { experiences, projects } = draft.profile;
  return {
    ...draft,
    profile: { ...draft.profile, experiences: items(experiences), projects: items(projects) },
  };
}

function dropSkill(draft: ProfileDraft, name: string) {
  const without = mapBulletSkills(draft, (skills) =>
    skills.includes(name) ? skills.filter((skill) => skill !== name) : skills,
  );
  return dropFromVariants(without, "skillNames", new Set([name]));
}

function renameSkill(draft: ProfileDraft, index: number, name: string): ProfileDraft {
  const { skills, variants } = draft.profile;
  const old = skills[index]?.name;
  // Two skills with one name would merge, and that could not be undone.
  const taken = skills.some((skill, i) => i !== index && skill.name.toLowerCase() === name.toLowerCase());
  if (old === undefined || !name || name === old || taken) return draft;
  const rename = (names: string[]) =>
    names.includes(old) ? names.map((skill) => (skill === old ? name : skill)) : names;
  let next = withProfile(draft, ["skills", index, "name"], name);
  next = mapBulletSkills(next, rename);
  next = withProfile(
    next,
    ["variants"],
    mapShared(variants, (variant) => {
      const skillNames = rename(variant.skillNames);
      return skillNames === variant.skillNames ? variant : { ...variant, skillNames };
    }),
  );
  return renameNotes(next, old, name);
}

/** An id no item of the draft has, in the shape the profile takes. */
export function newId(draft: ProfileDraft, prefix: string) {
  const { experiences, projects, education, variants } = draft.profile;
  const taken = new Set(
    [
      ...experiences,
      ...projects,
      ...education,
      ...variants,
      ...[...experiences, ...projects].flatMap((item) => item.bullets),
    ].map((item) => item.id),
  );
  let n = 1;
  while (taken.has(`${prefix}-${n}`)) n++;
  return `${prefix}-${n}`;
}
