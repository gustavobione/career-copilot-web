import { useId, useLayoutEffect, useRef } from "react";
import { DiscardDialog } from "@/app/perfil/editar/discard-dialog";
import { OverwriteDialog } from "@/app/perfil/editar/overwrite-dialog";
import type { EditorSession } from "@/app/perfil/editar/use-editor-session";
import { useEditor, useSlice } from "@/components/profile-editor/editor-store";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

const SAVE_STATES = {
  // Nothing changed since the draft was read.
  idle: "Rascunho salvo",
  saving: "Salvando…",
  saved: "Rascunho salvo",
  failed: "Não consegui salvar",
};

/** Stays on top: how the saving goes, what is missing and how the review ends. */
export function EditorHeader({
  session,
  onMissing,
  onPublish,
  onConfirm,
}: {
  session: EditorSession;
  onMissing: () => void;
  onPublish: () => void;
  onConfirm: () => void;
}) {
  const save = useSlice((state) => state.save);
  const saveError = useSlice((state) => state.saveError);
  const phase = useSlice((state) => state.phase);
  const missing = useSlice((state) => state.issues.length);
  const notice = useSlice((state) => state.notice);
  const { store } = useEditor();
  const busy = phase !== "ready";
  const conflict = phase === "conflict";
  const state = useRef<HTMLParagraphElement>(null);
  const publishButton = useRef<HTMLButtonElement>(null);
  if (phase === "gone") return null;

  function retry() {
    // The button goes away while it saves.
    state.current?.focus();
    void session.autosave.flush();
  }

  /** The buttons of the conflict go away with it: the focus goes to how the saving goes. */
  function choose(choice: () => void) {
    state.current?.focus();
    choice();
  }

  return (
    <div data-header className="sticky top-0 z-10 -mx-6 space-y-2 border-b bg-background px-6 py-3">
      <div className="flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1">
        {/* Always rendered, so that screen readers announce each change. */}
        <p
          ref={state}
          role="status"
          tabIndex={-1}
          data-testid="save-state"
          className={save === "failed" ? "text-destructive" : "text-muted-foreground"}
        >
          {conflict ? "Não salvo" : SAVE_STATES[save]}
        </p>
        <p aria-live="polite" className="text-muted-foreground">
          {notice}
        </p>
        {save === "failed" && (
          <>
            <p className="min-w-0 text-muted-foreground wrap-anywhere">{saveError}</p>
            <Button size="xs" variant="outline" onClick={retry}>
              Tentar de novo
            </Button>
          </>
        )}
      </div>
      {conflict ? (
        <Conflict
          onTake={() => choose(store.takeTheirs)}
          onKeep={() => choose(session.keepMine)}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {missing > 0 && (
            <Button variant="outline" onClick={onMissing} disabled={busy}>
              {missing === 1 ? "Falta 1 campo" : `Faltam ${missing} campos`}
            </Button>
          )}
          <Button
            ref={publishButton}
            onClick={onPublish}
            disabled={busy}
            focusableWhenDisabled
            className="aria-disabled:opacity-50 sm:ml-auto"
          >
            Salvar perfil
          </Button>
          <DiscardDialog onDiscard={session.discard} disabled={busy} />
          <OverwriteDialog
            question={session.overwrite}
            onCancel={session.cancelPublish}
            onConfirm={onConfirm}
            finalFocus={publishButton}
          />
        </div>
      )}
      {session.actionError && (
        <Alert variant="destructive">
          <AlertDescription className="wrap-anywhere">{session.actionError}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

/** Two drafts, and only the owner knows which one is wanted. */
function Conflict({ onTake, onKeep }: { onTake: () => void; onKeep: () => void }) {
  const alert = useRef<HTMLDivElement>(null);
  const warning = useId();
  useLayoutEffect(() => alert.current?.focus(), []);
  return (
    <Alert ref={alert} tabIndex={-1} variant="destructive">
      <AlertDescription className="space-y-2">
        <p>O rascunho mudou em outra aba ou em uma importação. O que você digitou por último ainda não foi salvo.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={onTake}>
            Carregar a versão nova
          </Button>
          <Button variant="outline" onClick={onKeep} aria-describedby={warning}>
            Ficar com a minha
          </Button>
          <p id={warning} className="text-muted-foreground">
            Ficar com a sua apaga o que mudou lá.
          </p>
        </div>
      </AlertDescription>
    </Alert>
  );
}
