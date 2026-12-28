import type { CvText } from "@/lib/api/browser";

type Hidden = CvText["hidden"];
type Content = { text: string; hidden: Hidden };

const PLACEHOLDER = /\[[A-Z]+_\d+\]/g;

/**
 * Swaps a term for `[OUTRO_n]` in every file: whole words, ignoring case. Each
 * spelling gets its own placeholder, so the API can put back exactly what was there.
 * Returns the same object for a file without the term.
 */
export function hideTerm<T extends Content>(
  files: T[],
  term: string,
): { files: T[]; found: boolean } {
  const words = term.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { files, found: false };
  const pattern = new RegExp(
    `(?<![\\p{L}\\p{N}])${words.map(escape).join("\\s+")}(?![\\p{L}\\p{N}])`,
    "giu",
  );
  let found = false;
  const hiddenFiles = files.map((file) => {
    const result = hideInFile(file, pattern);
    if (result !== file) found = true;
    return result;
  });
  return { files: hiddenFiles, found };
}

function hideInFile<T extends Content>(file: T, pattern: RegExp): T {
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

  let changed = false;
  const text = file.text.replace(pattern, (value: string, offset: number) => {
    const end = offset + value.length;
    if (taken.some(([from, to]) => offset < to && end > from)) return value;
    changed = true;
    let placeholder = placeholders.get(value);
    if (!placeholder) {
      placeholder = `[OUTRO_${++last}]`;
      placeholders.set(value, placeholder);
      hidden.push({ placeholder, value, kind: "OUTRO" });
    }
    return placeholder;
  });
  return changed ? { ...file, text, hidden } : file;
}

function escape(word: string) {
  return word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
