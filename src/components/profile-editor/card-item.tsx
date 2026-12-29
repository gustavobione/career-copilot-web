import type { ReactNode } from "react";
import { useSlice } from "@/components/profile-editor/editor-store";
import { countPending } from "@/components/profile-editor/issues";
import { countNotes } from "@/components/profile-editor/notes";
import { valueAt, type Path } from "@/components/profile-editor/paths";

type CardProps = {
  /** The item: `["experiences", 0]`. */
  path: Path;
  /** What to call it while it has no name: "Experiência". */
  fallback: string;
  /** Its name, from the item. */
  title: (item: unknown) => string;
};

/** The only part of a closed card: the name, what is pending and what to check. */
function CardSummary({ path, fallback, title }: CardProps) {
  const name = useSlice((state) => title(valueAt(state.draft?.profile, path)));
  const pending = useSlice((state) => countPending(state.issues, path.join(".")));
  const notes = useSlice((state) => (state.draft ? countNotes(state.draft, path) : 0));
  return (
    <summary className="cursor-pointer rounded-lg px-3 py-2 wrap-anywhere outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <span className="mr-2 font-medium">{name || `${fallback} ${Number(path.at(-1)) + 1}`}</span>
      {pending > 0 && (
        <span className="mr-2 text-destructive">{pending === 1 ? "1 pendência" : `${pending} pendências`}</span>
      )}
      {notes > 0 && <span className="text-muted-foreground">{notes} para conferir</span>}
    </summary>
  );
}

/** A card that opens and closes. What is closed stays in the page, to be searched and jumped to. */
export function CardItem({
  children,
  onToggle,
  ...card
}: CardProps & { children: ReactNode; onToggle?: (open: boolean) => void }) {
  return (
    <details
      data-item={card.path.slice(0, -1).join(".")}
      onToggle={onToggle && ((event) => onToggle(event.currentTarget.open))}
      className="rounded-lg ring-1 ring-foreground/10"
    >
      <CardSummary {...card} />
      <div className="space-y-3 px-3 pt-4 pb-3">{children}</div>
    </details>
  );
}
