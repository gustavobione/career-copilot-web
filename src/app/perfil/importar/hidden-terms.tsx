import { useEffect, useRef } from "react";
import type { HiddenTermsState } from "@/app/perfil/importar/use-hidden-terms";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { HiddenTerm } from "@/lib/api/browser";

export function HiddenTerms({
  state,
  onRemove,
  focusStep,
}: {
  state: HiddenTermsState;
  onRemove: (term: HiddenTerm) => void;
  /** Where the focus goes once there is no list left. */
  focusStep: () => void;
}) {
  const { terms, failed, retrying, removedAt, focusMoved } = state;
  const summary = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  /** "Tentar de novo" goes away once the list is read, and the focus was on it. */
  const retried = useRef(false);

  // The button that was pressed is gone: the next one takes the focus.
  useEffect(() => {
    if (!removedAt) return;
    focusMoved();
    // Unless the owner has already moved somewhere else.
    if (document.activeElement !== document.body) return;
    const next = list.current?.querySelectorAll("button")[removedAt.index];
    if (next) next.focus();
    else if (summary.current) summary.current.focus();
    else focusStep();
  }, [removedAt, focusMoved, focusStep]);

  useEffect(() => {
    if (!retried.current || failed) return;
    retried.current = false;
    if (document.activeElement !== document.body) return;
    if (summary.current) summary.current.focus();
    else focusStep();
  }, [failed, focusStep]);

  return (
    <>
      {failed && (
        <Alert variant="destructive">
          <AlertDescription className="space-y-2">
            <p>Não consegui carregar os termos ocultos.</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                retried.current = true;
                state.retry();
              }}
              disabled={retrying}
              focusableWhenDisabled
              className="aria-disabled:opacity-50"
            >
              Tentar de novo
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {state.removeError && (
        <Alert variant="destructive">
          <AlertDescription className="wrap-anywhere">{state.removeError}</AlertDescription>
        </Alert>
      )}

      {terms.length > 0 && (
        <details>
          <summary ref={summary} className="cursor-pointer font-medium">
            Termos sempre ocultos ({terms.length})
          </summary>
          <p className="mt-2 text-muted-foreground">
            Estes termos ficam só no seu PC e não vão ao Claude em nenhuma importação.
          </p>
          <ul ref={list} className="mt-2 divide-y rounded-xl ring-1 ring-foreground/10">
            {terms.map((term) => (
              <li key={term.id} className="flex items-center justify-between gap-2 px-4 py-2">
                <span className="min-w-0 wrap-anywhere">{term.value}</span>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Deixar de ocultar ${term.value}`}
                  onClick={() => onRemove(term)}
                  disabled={state.removing}
                  focusableWhenDisabled
                  className="shrink-0 aria-disabled:opacity-50"
                >
                  Deixar de ocultar
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
