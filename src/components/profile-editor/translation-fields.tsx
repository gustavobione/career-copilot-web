import type { ReactNode } from "react";
import { AttentionDetails } from "@/components/profile-editor/attention-details";
import type { Path } from "@/components/profile-editor/paths";

const ENGLISH = ["translations.en"];

/** The "Inglês" block of an item: its translated fields. */
export function TranslationFields({ item, children }: { item: Path; children: ReactNode }) {
  return (
    <AttentionDetails item={item} parts={ENGLISH} label="Inglês">
      {children}
    </AttentionDetails>
  );
}
