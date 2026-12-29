import { useState, useSyncExternalStore } from "react";
import { useSlice } from "@/components/profile-editor/editor-store";
import { FieldFrame, useValue } from "@/components/profile-editor/field";
import type { Path } from "@/components/profile-editor/draft-state";
import { Input } from "@/components/ui/input";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Desktop Firefox and Safari show a month input as a text box. */
function hasNoPicker() {
  const input = document.createElement("input");
  input.setAttribute("type", "month");
  return input.type === "text";
}
const never = () => () => {};

/** An "AAAA-MM" date; with `openLabel`, a box for the `null` of "no end". */
export function MonthField({ path, label, openLabel }: { path: Path; label: string; openLabel?: string }) {
  const [value, set] = useValue<string | null>(path);
  const textBox = useSyncExternalStore(never, hasNoPicker, () => false);
  /** What is in the box while typing, and the draft value it was typed over. */
  const [typed, setTyped] = useState<{ text: string; over: string | null } | null>(null);
  const issue = useSlice((state) => state.issues.some((other) => other.path === path.join(".")));
  const open = value === null;
  const typing = typed !== null && typed.over === value;
  // A year the CV brought, not four digits on the way to a month.
  const draftYear = /^\d{4}$/.test(value ?? "") && !(typing && typed.text === value);

  function type(text: string) {
    // The year stays until there is a month to take its place.
    const keep = draftYear && !MONTH.test(text);
    setTyped({ text, over: keep ? value : text });
    if (!keep) set(text);
  }

  let message: string | undefined;
  if (draftYear) message = `O CV só traz o ano (${value}). Escolha o mês.`;
  // The server's words for a half typed month say nothing to the owner.
  else if (textBox && issue && value && !MONTH.test(value)) message = "Use o formato AAAA-MM.";

  return (
    <FieldFrame path={path} label={label} message={message} hint={textBox ? "Formato: AAAA-MM." : undefined}>
      {(control) => (
        <>
          <Input
            // With the box checked, what is pending is the box: this cannot take the focus.
            {...(open ? { "aria-label": label } : control)}
            type={textBox ? "text" : "month"}
            placeholder={textBox ? "AAAA-MM" : undefined}
            value={open ? "" : typing ? typed.text : draftYear ? "" : value}
            disabled={open}
            onChange={(event) => type(event.target.value)}
          />
          {openLabel && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                {...(open ? { ...control, id: undefined } : {})}
                className="size-4 accent-primary"
                checked={open}
                onChange={(event) => set(event.target.checked ? null : "")}
              />
              {openLabel}
            </label>
          )}
        </>
      )}
    </FieldFrame>
  );
}
