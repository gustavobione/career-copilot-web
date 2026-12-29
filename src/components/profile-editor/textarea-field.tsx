import type { ComponentProps, ReactNode } from "react";
import type { Path } from "@/components/profile-editor/draft-state";
import { FieldFrame, useValue } from "@/components/profile-editor/field";
import { Textarea } from "@/components/ui/textarea";

/** A longer text of the draft, in a box that grows with it. */
export function TextareaField({
  path,
  label,
  ...textarea
}: { path: Path; label: ReactNode } & ComponentProps<typeof Textarea>) {
  const [value, set] = useValue<string>(path);
  return (
    <FieldFrame path={path} label={label}>
      {(control) => (
        <Textarea {...textarea} {...control} value={value ?? ""} onChange={(event) => set(event.target.value)} />
      )}
    </FieldFrame>
  );
}
