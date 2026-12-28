"use client";

import { useActionState, useId, useState, type ChangeEvent } from "react";
import { importProfileAction, type ImportState } from "@/app/perfil/actions";
import { ApiOffline } from "@/components/api-offline";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function ProfileImportForm({ replaces = false }: { replaces?: boolean }) {
  const id = useId();
  const [yaml, setYaml] = useState("");
  const [state, formAction, pending] = useActionState(
    async (prev: ImportState, formData: FormData) => {
      const next = await importProfileAction(prev, formData);
      // React resets only uncontrolled fields; the text is kept unless the import worked.
      if (next.status === "ok") setYaml("");
      return next;
    },
    { status: "idle" },
  );

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) setYaml(await file.text());
  }

  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor={`${id}-file`} className="block font-medium">
          Arquivo YAML
        </label>
        <Input
          id={`${id}-file`}
          type="file"
          accept=".yaml,.yml"
          disabled={pending}
          onChange={readFile}
          // Choosing the same file again, after editing it, must fire `change`.
          onClick={(event) => (event.currentTarget.value = "")}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor={`${id}-yaml`} className="block font-medium">
          Conteúdo YAML
        </label>
        <Textarea
          id={`${id}-yaml`}
          name="yaml"
          value={yaml}
          onChange={(event) => setYaml(event.target.value)}
          readOnly={pending}
          placeholder="Escolha um arquivo ou cole o YAML aqui."
          spellCheck={false}
          className="max-h-96 min-h-40 font-mono"
        />
      </div>

      {!pending && state.status === "offline" && <ApiOffline />}
      {!pending && state.status === "error" && (
        <Alert variant="destructive">
          <AlertDescription className="space-y-2 wrap-anywhere">
            <div>{state.message}</div>
            {state.issues.length > 0 && (
              <ul className="list-disc space-y-1 pl-5">
                {state.issues.map((issue, index) => (
                  <li key={index}>
                    {issue.path} — {issue.message}
                  </li>
                ))}
              </ul>
            )}
          </AlertDescription>
        </Alert>
      )}

      {replaces && (
        <p id={`${id}-replaces`} className="text-muted-foreground">
          Importar substitui o perfil atual.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          disabled={pending || !yaml.trim()}
          // A natively disabled button drops the keyboard focus: while sending, and after a
          // success empties the text.
          focusableWhenDisabled={pending || state.status === "ok"}
          aria-describedby={replaces ? `${id}-replaces` : undefined}
          className="aria-disabled:opacity-50"
        >
          {pending ? "Importando…" : "Importar"}
        </Button>
        {/* Always rendered, so screen readers announce the text when it appears. */}
        <p role="status">{!pending && state.status === "ok" && "Perfil importado."}</p>
      </div>
    </form>
  );
}
