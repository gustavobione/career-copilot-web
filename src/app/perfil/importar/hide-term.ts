import type { CvText } from "@/lib/api/browser";

type Hidden = CvText["hidden"];
type Content = { text: string; hidden: Hidden };

const PLACEHOLDER = /\[[A-Z]+_\d+\]/g;

/** A term as it goes to the list: NFC, trimmed, single spaces. */
export function cleanTerm(term: string) {
  return term.normalize("NFC").trim().replace(/\s+/g, " ");
}

/** What tells two terms apart, as in the API: no case, no accents, single spaces. */
export function termKey(term: string) {
  return cleanTerm(term.normalize("NFD").replace(/\p{M}/gu, "")).toLowerCase();
}

/**
 * Swaps a term for `[OUTRO_n]` in every file: whole words, ignoring case. Each
 * spelling found gets its own placeholder, so the API can put back exactly what was
 * there. The term as typed goes to every file's list, found or not: the API also sends
 * the texts of the profile with a file, hidden by that file's list.
 */
export function hideTerm<T extends Content>(
  files: T[],
  term: string,
): { files: T[]; found: boolean } {
  const value = cleanTerm(term);
  if (!value) return { files, found: false };
  // A letter, a number or a loose accent on either side means a longer word.
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}\\p{M}])${value.split(" ").map(escape).join("\\s+")}(?![\\p{L}\\p{N}\\p{M}])`,
    "giu",
  );
  let found = false;
  const hiddenFiles = files.map((file) => {
    const result = hideInFile(file, value, pattern);
    if (result.text !== file.text) found = true;
    return result;
  });
  return { files: hiddenFiles, found };
}

/**
 * Takes terms back: the `OUTRO` entries whose value is one of them (by `termKey`) leave
 * the list, and the text shows what they held again. The list sent to the API would
 * otherwise store them once more. Data of another entry inside such a value stays hidden.
 */
export function showTerms<T extends Content>(file: T, keys: Set<string>): T {
  const values = new Map(file.hidden.map((item) => [item.placeholder, item.value]));
  const whole = (value: string) =>
    value.replace(PLACEHOLDER, (found) => values.get(found) ?? found);
  const taken = file.hidden.filter(
    (item) => item.kind === "OUTRO" && keys.has(termKey(whole(item.value))),
  );
  if (taken.length === 0) return file;

  const hidden = file.hidden.filter((item) => !taken.includes(item));
  // One search for all, longest first, so that nothing is looked for inside a placeholder.
  const others = [...hidden].sort((a, b) => b.value.length - a.value.length);
  const placeholders = new Map(others.map((item) => [item.value, item.placeholder]));
  const inside =
    others.length > 0 &&
    new RegExp(
      `(?<![\\p{L}\\p{N}\\p{M}])(?:${others.map((item) => escape(item.value)).join("|")})(?![\\p{L}\\p{N}\\p{M}])`,
      "gu",
    );
  const shown = new Map(
    taken.map((item) => {
      const value = whole(item.value);
      return [
        item.placeholder,
        inside ? value.replace(inside, (found) => placeholders.get(found)!) : value,
      ];
    }),
  );
  const text = file.text.replace(PLACEHOLDER, (found) => shown.get(found) ?? found);
  return { ...file, text, hidden };
}

function hideInFile<T extends Content>(file: T, term: string, pattern: RegExp): T {
  const taken = [...file.text.matchAll(PLACEHOLDER)].map(
    (match) => [match.index, match.index + match[0].length] as const,
  );
  const hidden = [...file.hidden];
  const placeholders = new Map(hidden.map((item) => [item.value, item.placeholder]));
  let last = Math.max(
    0,
    ...[file.text, ...hidden.map((item) => item.placeholder)].flatMap((source) =>
      [...source.matchAll(/\[OUTRO_(\d+)\]/g)].map((match) => Number(match[1])),
    ),
  );
  /** The placeholder of a spelling, added to the list the first time. */
  const placeholderOf = (value: string) => {
    let placeholder = placeholders.get(value);
    if (!placeholder) {
      placeholder = `[OUTRO_${++last}]`;
      placeholders.set(value, placeholder);
      hidden.push({ placeholder, value, kind: "OUTRO" });
    }
    return placeholder;
  };

  const text = file.text.replace(pattern, (value: string, offset: number) => {
    const end = offset + value.length;
    if (taken.some(([from, to]) => offset < to && end > from)) return value;
    return placeholderOf(value);
  });
  placeholderOf(term);
  const unchanged = text === file.text && hidden.length === file.hidden.length;
  return unchanged ? file : { ...file, text, hidden };
}

function escape(word: string) {
  return word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
