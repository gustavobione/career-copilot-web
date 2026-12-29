import { dropNotes, isOf, languageKey, noteTarget, type NoteOwner } from "@/components/profile-editor/notes";
import { valueAt, type ListPath, type Path } from "@/components/profile-editor/paths";
import type { ProfileDraft } from "@/lib/api/browser";

type Profile = ProfileDraft["profile"];

export { noteTarget, valueAt, type ListPath, type Path };

export type DraftAction =
  | { type: "set"; path: Path; value: unknown }
  | { type: "add"; list: ListPath; item: unknown }
  | { type: "remove"; list: ListPath; index: number }
  /** Swaps two positions, which need not be neighbours. */
  | { type: "move"; list: ListPath; index: number; by: number }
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

function moveLanguageNotes(before: ProfileDraft, after: ProfileDraft, index: number) {
  const from = languageKey(before.profile.languages[index]);
  const to = languageKey(after.profile.languages[index]);
  // A name shared with another language, even while being typed, does not tell whose a note is.
  const shared = (key: string) =>
    before.profile.languages.some((other, i) => i !== index && languageKey(other) === key);
  if (from === to || shared(from) || shared(to)) return after;
  return renameNotes(after, { list: "languages", itemId: from }, to);
}

function renameNotes(draft: ProfileDraft, from: NoteOwner, to: string): ProfileDraft {
  if (!draft.notes.some((note) => isOf(note, from))) return draft;
  return {
    ...draft,
    notes: draft.notes.map((note) => (isOf(note, from) ? { ...note, itemId: to } : note)),
  };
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
  /** What had notes, to take them along. */
  const gone: NoteOwner[] = [];

  if (top === "experiences" || top === "projects") {
    const bulletIds = (removed as Profile["experiences"][number]).bullets.map((bullet) => bullet.id);
    next = dropFromVariants(next, "bulletIds", new Set(bulletIds));
    gone.push({ list: top, itemId: removed.id }, ...bulletIds.map((id) => ({ list: "bullets" as const, itemId: id })));
  } else if (path.at(-1) === "bullets") {
    next = dropFromVariants(next, "bulletIds", new Set([removed.id]));
    gone.push({ list: "bullets", itemId: removed.id });
  } else if (top === "skills") {
    next = dropSkill(next, removed.name);
    gone.push({ list: "skills", itemId: removed.name });
  } else if (top === "variants") {
    next = { ...next, files: next.files.filter((file) => file.variantId !== removed.id) };
    gone.push({ list: "variants", itemId: removed.id });
  } else if (top === "education") {
    gone.push({ list: "education", itemId: removed.id });
  } else if (top === "languages") {
    const key = languageKey(removed);
    if (!next.profile.languages.some((other) => languageKey(other) === key)) gone.push({ list: "languages", itemId: key });
  }

  const notes = dropNotes(next.notes, gone);
  return notes === next.notes ? next : { ...next, notes };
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
  return renameNotes(next, { list: "skills", itemId: old }, name);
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
