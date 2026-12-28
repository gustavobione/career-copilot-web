import type { Ref } from "react";
import Link from "next/link";
import { ClaudeConnection } from "@/app/perfil/importar/claude-connection";
import { isConnected } from "@/app/perfil/importar/use-claude-status";
import type { CvFile } from "@/app/perfil/importar/use-cv-files";
import type { CvImportState } from "@/app/perfil/importar/use-cv-import";
import { ApiOffline } from "@/components/api-offline";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { CircleAlert, CircleCheck, CircleDashed, LoaderCircle } from "lucide-react";

export function SendStep({
  state,
  cancelRef,
}: {
  state: CvImportState;
  cancelRef: Ref<HTMLButtonElement>;
}) {
  const { queued, running, stop } = state;
  const connected = isConnected(state.claude.status);
  const missing = queued.some((file) => file.status !== "done");

  return (
    <div className="space-y-4">
      {!running && missing && !connected && (
        <ClaudeConnection claude={state.claude} />
      )}
      {state.startError && (
        <Alert variant="destructive">
          <AlertDescription className="wrap-anywhere">{state.startError}</AlertDescription>
        </Alert>
      )}
      {stop?.kind === "offline" && <ApiOffline />}
      {stop?.kind === "error" && (
        <Alert variant="destructive">
          <AlertDescription className="wrap-anywhere">{stop.message}</AlertDescription>
        </Alert>
      )}

      <ul className="divide-y rounded-xl ring-1 ring-foreground/10">
        {queued.map((file) => (
          <FileStatus key={file.id} file={file} running={running} />
        ))}
      </ul>

      <div className="flex flex-wrap gap-2">
        {running ? (
          // Keyed: a second Enter on "Cancelar" must not land on the retry button.
          <Button key="cancel" ref={cancelRef} variant="outline" onClick={state.cancel}>
            Cancelar
          </Button>
        ) : (
          <>
            {missing && (
              <Button
                key="retry"
                ref={cancelRef}
                onClick={state.retry}
                disabled={!connected}
                focusableWhenDisabled
                className="aria-disabled:opacity-50"
              >
                Tentar os que faltam
              </Button>
            )}
            {queued.some((file) => file.status === "done") && (
              <Link
                href="/perfil/editar"
                className={buttonVariants({ variant: missing ? "outline" : "default" })}
              >
                Revisar o perfil
              </Link>
            )}
            <Button variant="ghost" onClick={state.restart}>
              Importar outros PDFs
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function FileStatus({ file, running }: { file: CvFile; running: boolean }) {
  const [Icon, label] = {
    pending: [CircleDashed, running ? "Na fila" : "Falta enviar"],
    sending: [LoaderCircle, "Organizando…"],
    done: [CircleCheck, "Pronto"],
    error: [CircleAlert, "Erro"],
  }[file.status] as [typeof CircleCheck, string];

  return (
    <li className="space-y-1 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="min-w-0 font-medium wrap-anywhere">{file.name}</h3>
        <p
          className={`flex items-center gap-1.5 ${file.status === "error" ? "text-destructive" : "text-muted-foreground"}`}
        >
          <Icon
            className={`size-4 ${file.status === "sending" ? "motion-safe:animate-spin" : ""}`}
            aria-hidden
          />
          {label}
        </p>
      </div>
      {file.sendError && <p className="text-destructive wrap-anywhere">{file.sendError}</p>}
    </li>
  );
}
