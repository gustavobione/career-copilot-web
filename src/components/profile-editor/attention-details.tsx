import { useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "cn";
import { useSlice } from "@/components/profile-editor/editor-store";
import { countPending } from "@/components/profile-editor/issues";
import { countNotes } from "@/components/profile-editor/notes";
import type { Path } from "@/components/profile-editor/paths";

/**
 * A block that stays closed until something in `parts` of the item asks for attention.
 * It opens by itself when a pending field or a note appears, and never closes by itself.
 */
export function AttentionDetails({
  item,
  parts,
  label,
  className,
  children,
}: {
  item: Path;
  parts: string[];
  label: string;
  className?: string;
  children: ReactNode;
}) {
  const wanting = useSlice((state) =>
    parts.reduce(
      (total, part) =>
        total +
        countPending(state.issues, `${item.join(".")}.${part}`) +
        (state.draft ? countNotes(state.draft, item, part) : 0),
      0,
    ),
  );
  const details = useRef<HTMLDetailsElement>(null);
  const before = useRef(0);

  useLayoutEffect(() => {
    if (wanting > before.current) details.current!.open = true;
    before.current = wanting;
  }, [wanting]);

  return (
    <details ref={details} className={cn("rounded-lg ring-1 ring-foreground/10", className)}>
      <summary className="cursor-pointer rounded-lg px-3 py-2 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        {label}
      </summary>
      <div className="space-y-3 px-3 pt-4 pb-3">{children}</div>
    </details>
  );
}
