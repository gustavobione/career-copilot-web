/** Where something is, from `draft.profile`: `["education", 0, "course"]`. */
export type Path = (string | number)[];
export type ListPath = Path;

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
