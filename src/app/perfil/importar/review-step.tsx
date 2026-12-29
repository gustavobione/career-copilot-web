import { useEffect, useId, useRef } from "react";
import { ClaudeConnection } from "@/app/perfil/importar/claude-connection";
import { HiddenList } from "@/app/perfil/importar/hidden-list";
import { isConnected } from "@/app/perfil/importar/use-claude-status";
import { textError, tooBig, type CvFile } from "@/app/perfil/importar/use-cv-files";
import type { CvImportState } from "@/app/perfil/importar/use-cv-import";
import { LANGUAGES } from "@/components/profile-editor/labels";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { CvText } from "@/lib/api/browser";

export function ReviewStep({ state }: { state: CvImportState }) {
  const id = useId();
  const count = state.ready.length;
  const blocked = blockedReason(state);

  return (
    <div className="space-y-4">
      <ClaudeConnection claude={state.claude} />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          state.hide();
        }}
        className="space-y-1.5"
      >
        <label htmlFor={`${id}-term`} className="block font-medium">
          Ocultar também
        </label>
        <div className="flex gap-2">
          <Input
            id={`${id}-term`}
            value={state.term}
            onChange={(event) => state.setTerm(event.target.value)}
            readOnly={state.running}
            // Browser spell checkers may send what is typed to their own servers.
            spellCheck={false}
            autoComplete="off"
            aria-describedby={`${id}-term-hint`}
          />
          <Button
            type="submit"
            variant="outline"
            disabled={state.reading || state.running || count === 0}
          >
            Ocultar
          </Button>
        </div>
        <p id={`${id}-term-hint`} className="text-muted-foreground">
          Uma palavra ou frase que não deve sair do seu PC, em todos os CVs.
        </p>
        {state.termMessage && <p className="wrap-anywhere">{state.termMessage}</p>}
      </form>

      <ul className="space-y-4">
        {state.files.map((file) => (
          <li key={file.id}>
            <ReviewFile file={file} state={state} />
          </li>
        ))}
      </ul>

      {state.startError && (
        <Alert variant="destructive">
          <AlertDescription className="wrap-anywhere">{state.startError}</AlertDescription>
        </Alert>
      )}

      <div id={`${id}-privacy`} className="space-y-1 text-muted-foreground">
        <p>Seu nome, contatos e links não são enviados.</p>
        {state.from !== "EMPTY" && (
          <p>
            Para ligar os CVs em inglês, os textos em português que já estão no perfil também vão,
            sem esses dados.
          </p>
        )}
      </div>
      {blocked && <p id={`${id}-blocked`}>{blocked}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={state.back} disabled={state.running}>
          Voltar
        </Button>
        <Button
          onClick={state.send}
          disabled={!state.canSend}
          focusableWhenDisabled
          aria-describedby={blocked ? `${id}-privacy ${id}-blocked` : `${id}-privacy`}
          className="aria-disabled:opacity-50"
        >
          {state.running
            ? "Preparando…"
            : `Enviar ${count} ${count === 1 ? "CV" : "CVs"} ao Claude`}
        </Button>
      </div>
    </div>
  );
}

/** Why the send button is off, said next to it: the list above may be long. */
function blockedReason({ claude, reading, ready }: CvImportState) {
  if (claude.status && !isConnected(claude.status)) {
    return "Conecte o Claude para enviar. O motivo está no começo desta etapa.";
  }
  if (reading) return "Aguarde a leitura dos PDFs.";
  if (ready.length === 0) return "Nenhum PDF pôde ser lido. Volte e escolha outros.";
  if (ready.some((file) => textError(file.cv.text))) return "Corrija o texto com aviso para enviar.";
  return "";
}

function ReviewFile({ file, state }: { file: CvFile; state: CvImportState }) {
  const id = useId();
  const { cv } = file;
  const error = cv ? textError(cv.text) : "";
  const heading = useRef<HTMLHeadingElement>(null);
  const retriable =
    (file.read === "error" && !tooBig(file.file)) || (file.read === "reading" && file.retried);

  // "Tentar de novo" goes away once the PDF is read.
  useEffect(() => {
    if (file.retried && file.read === "ok" && document.activeElement === document.body) {
      heading.current?.focus();
    }
  }, [file.retried, file.read]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h3 id={`${id}-name`} ref={heading} tabIndex={-1} className="wrap-anywhere outline-none">
            {file.name}
          </h3>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {file.read === "reading" && <p className="text-muted-foreground">Lendo…</p>}
        {file.read === "error" && (
          <Alert variant="destructive">
            <AlertDescription className="wrap-anywhere">{file.readError}</AlertDescription>
          </Alert>
        )}
        {retriable && (
          <Button
            variant="outline"
            onClick={() => state.retryRead(file.id)}
            // One PDF is read at a time.
            disabled={state.reading || state.running}
            focusableWhenDisabled
            aria-describedby={`${id}-name`}
            className="aria-disabled:opacity-50"
          >
            Tentar de novo
          </Button>
        )}
        {cv && (
          <>
            <label className="flex flex-wrap items-center gap-2 font-medium">
              Idioma
              <NativeSelect
                aria-label={`Idioma de ${file.name}`}
                value={cv.lang}
                disabled={state.running}
                onChange={(event) =>
                  state.edit(file.id, { lang: event.target.value as CvText["lang"] })
                }
                className="font-normal"
              >
                <NativeSelectOption value="pt-BR">{LANGUAGES["pt-BR"]}</NativeSelectOption>
                <NativeSelectOption value="en">{LANGUAGES.en}</NativeSelectOption>
              </NativeSelect>
            </label>
            <div className="space-y-1.5">
              <label htmlFor={`${id}-text`} className="block font-medium wrap-anywhere">
                Texto que vai ao Claude
              </label>
              <Textarea
                id={`${id}-text`}
                // The file tells apart the fields, which look the same.
                aria-label={`Texto que vai ao Claude — ${file.name}`}
                value={cv.text}
                readOnly={state.running}
                onChange={(event) => state.edit(file.id, { text: event.target.value })}
                spellCheck={false}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-error` : undefined}
                className="max-h-80 min-h-40 font-mono wrap-anywhere"
              />
              {error && (
                <p id={`${id}-error`} className="text-destructive">
                  {error}
                </p>
              )}
            </div>
            <HiddenList cv={cv} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
