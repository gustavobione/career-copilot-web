import { useId } from "react";
import Link from "next/link";
import { ClaudeConnection } from "@/app/perfil/importar/claude-connection";
import { HiddenTerms } from "@/app/perfil/importar/hidden-terms";
import type { CvImportState } from "@/app/perfil/importar/use-cv-import";
import type { Source } from "@/app/perfil/importar/use-draft-choice";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ChooseStep({
  state,
  hasProfile,
  focusStep,
}: {
  state: CvImportState;
  hasProfile: boolean;
  focusStep: () => void;
}) {
  const { hasDraft, draftUnreadable } = state;
  const sources: { value: Source; label: string }[] = [];
  if (hasDraft) sources.push({ value: "DRAFT", label: "Juntar à revisão em andamento" });
  if (hasDraft || hasProfile || draftUnreadable) sources.push({ value: "EMPTY", label: "Começar do zero" });
  if (hasProfile) sources.push({ value: "PROFILE", label: "Juntar ao perfil atual" });
  const id = useId();
  const { chosen, files } = state;
  const names = chosen.length > 0 ? chosen : files;

  return (
    <div className="space-y-4">
      <ClaudeConnection claude={state.claude} />

      {state.gone && (
        <Alert variant="destructive">
          <AlertDescription>{state.gone}</AlertDescription>
        </Alert>
      )}

      {sources.length > 0 && (
        <fieldset className="space-y-1.5">
          <legend className="mb-1.5 font-medium">Onde colocar os CVs</legend>
          {sources.map(({ value, label }) => (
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

      {hasDraft && (
        <Alert role="note">
          <AlertDescription>
            Já existe um rascunho em revisão.{" "}
            {state.from !== "DRAFT" && "Enviar novos CVs substitui esse rascunho. "}
            <Link href="/perfil/editar">Continuar a revisão</Link>
          </AlertDescription>
        </Alert>
      )}

      {draftUnreadable && (
        <Alert role="note">
          <AlertDescription>
            Já existe um rascunho em revisão, mas não deu para abri-lo. Enviar novos CVs substitui
            esse rascunho.
          </AlertDescription>
        </Alert>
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

      <HiddenTerms state={state.hiddenTerms} onRemove={state.takeBack} focusStep={focusStep} />
    </div>
  );
}
