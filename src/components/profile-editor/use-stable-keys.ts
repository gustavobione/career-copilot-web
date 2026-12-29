import { useState } from "react";

type Keyed = { text: string; names: string[]; keys: number[]; next: number };

/** The keys of the new names: a name keeps its key, and so does the row renamed in place. */
function rekey(last: Keyed, text: string): Keyed {
  const names = text ? text.split("\n") : [];
  const free = new Map(last.names.map((name, index) => [name, last.keys[index]]));
  const sameLength = names.length === last.names.length;
  let { next } = last;
  const keys = names.map((name, index) => {
    const key = free.get(name);
    if (key !== undefined) {
      free.delete(name);
      return key;
    }
    return sameLength && !names.includes(last.names[index]) ? last.keys[index] : next++;
  });
  return { text, names, keys, next };
}

/** A React key for each item of a list that has only names, given one per line. */
export function useStableKeys(text: string) {
  const [keyed, setKeyed] = useState(() => rekey({ text: "", names: [], keys: [], next: 0 }, text));
  if (keyed.text !== text) setKeyed(rekey(keyed, text));
  return keyed;
}
