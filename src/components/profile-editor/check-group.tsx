import type { Path } from "@/components/profile-editor/draft-state";
import { FieldFrame, useValue } from "@/components/profile-editor/field";

/** Which values of an enum are chosen, kept in the order of the options. */
export function CheckGroup({
  path,
  legend,
  options,
}: {
  path: Path;
  legend: string;
  options: Record<string, string>;
}) {
  const [chosen = [], set] = useValue<string[]>(path);
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 font-medium">{legend}</legend>
      <FieldFrame path={path} list>
        {(control) => (
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {Object.entries(options).map(([value, label], index) => (
              <label key={value} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  // The first box stands for the group: the focus can only go to a control.
                  {...(index === 0 ? control : {})}
                  className="size-4 accent-primary"
                  checked={chosen.includes(value)}
                  onChange={(event) =>
                    set(
                      Object.keys(options).filter((other) =>
                        other === value ? event.target.checked : chosen.includes(other),
                      ),
                    )
                  }
                />
                {label}
              </label>
            ))}
          </div>
        )}
      </FieldFrame>
    </fieldset>
  );
}
