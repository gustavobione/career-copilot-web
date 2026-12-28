import { useId } from "react";
import Link from "next/link";
import { ClaudeConnection } from "@/app/perfil/importar/claude-connection";
import type { CvImportState } from "@/app/perfil/importar/use-cv-import";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DraftSource } from "@/lib/api/browser";

const SOURCES: { value: DraftSource; label: string }[] = [
  { value: "EMPTY", label: "Começar do zero" },
  { value: "PROFILE", label: "Juntar ao perfil atual" },
];

export function ChooseStep({
  state,
  hasProfile,
  hasDraft,
}: {
  state: CvImportState;
  hasProfile: boolean;
  hasDraft: boolean;
}) {
  const id = useId();
  const { chosen, files } = state;
  const names = chosen.length > 0 ? chosen : files;

  return (
    <div className="space-y-4">
      <ClaudeConnection status={state.claude.status} onRetry={state.claude.check} />

      {hasDraft && (
        <Alert role="note">
          <AlertDescription>
            Já existe um rascunho em revisão. Enviar novos CVs substitui esse rascunho.{" "}
            <Link href="/perfil/editar">Continuar a revisão</Link>
          </AlertDescription>
        </Alert>
      )}

      {hasProfile && (
        <fieldset className="space-y-1.5">
          <legend className="mb-1.5 font-medium">Já existe um perfil</legend>
          {SOURCES.map(({ value, label }) => (
            <label key={value} className="flex items-center gap-2">
              <input
                type="radio"
                name={`${id}-from`}
                value={value}
                checked={state.from === value}
                onChange={() => state.setFrom(value)}
                className="size-4 accent-primary"
              />
              {label}
            </label>
          ))}
        </fieldset>
      )}

      <div className="space-y-1.5">
        <label htmlFor={`${id}-files`} className="block font-medium">
          CVs em PDF
        </label>
        <Input
          id={`${id}-files`}
          type="file"
          multiple
          accept=".pdf,application/pdf"
          onChange={(event) => state.setChosen([...(event.target.files ?? [])])}
          // Choosing the same files again must fire `change`.
          onClick={(event) => (event.currentTarget.value = "")}
          aria-describedby={`${id}-hint`}
        />
        <p id={`${id}-hint`} className="text-muted-foreground">
          Os PDFs são lidos no seu PC. Nada vai ao Claude antes de você conferir o texto.
        </p>
        {names.length > 0 && (
          <ul aria-label="Arquivos escolhidos" className="list-disc pl-5 wrap-anywhere">
            {names.map((file, index) => (
              <li key={index}>{file.name}</li>
            ))}
          </ul>
        )}
      </div>

      <Button onClick={state.readChosen} disabled={names.length === 0}>
        {chosen.length === 0 && files.length > 0
          ? "Continuar"
          : chosen.length > 1
            ? `Ler ${chosen.length} PDFs`
            : "Ler o PDF"}
      </Button>
    </div>
  );
}
