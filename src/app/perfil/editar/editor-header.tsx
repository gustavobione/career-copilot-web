import { useRef } from "react";
import { DiscardDialog } from "@/app/perfil/editar/discard-dialog";
import type { EditorSession } from "@/app/perfil/editar/use-editor-session";
import { useSlice } from "@/components/profile-editor/editor-store";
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
}: {
  session: EditorSession;
  onMissing: () => void;
  onPublish: () => void;
}) {
  const save = useSlice((state) => state.save);
  const saveError = useSlice((state) => state.saveError);
  const phase = useSlice((state) => state.phase);
  const missing = useSlice((state) => state.issues.length);
  const busy = phase !== "ready";
  const state = useRef<HTMLParagraphElement>(null);
  if (phase === "gone") return null;

  function retry() {
    // The button goes away while it saves.
    state.current?.focus();
    void session.autosave.flush();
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
          {SAVE_STATES[save]}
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
      <div className="flex flex-wrap items-center gap-2">
        {missing > 0 && (
          <Button variant="outline" onClick={onMissing} disabled={busy}>
            {missing === 1 ? "Falta 1 campo" : `Faltam ${missing} campos`}
          </Button>
        )}
        <Button
          onClick={onPublish}
          disabled={busy}
          focusableWhenDisabled
          className="aria-disabled:opacity-50 sm:ml-auto"
        >
          Salvar perfil
        </Button>
        <DiscardDialog onDiscard={session.discard} disabled={busy} />
      </div>
      {session.actionError && (
        <Alert variant="destructive">
          <AlertDescription className="wrap-anywhere">{session.actionError}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
