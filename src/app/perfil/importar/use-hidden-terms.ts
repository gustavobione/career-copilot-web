// The terms the API keeps and hides in every import, which the owner can take back.
import { useCallback, useEffect, useRef, useState } from "react";
import { reason, UNEXPECTED } from "@/app/perfil/importar/failure";
import { getHiddenTerms, removeHiddenTerm, type HiddenTerm } from "@/lib/api/browser";

/** Read every time the list comes to be `shown`. */
export function useHiddenTerms(shown: boolean) {
  const [terms, setTerms] = useState<HiddenTerm[]>([]);
  const [failed, setFailed] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState("");
  /** Where the term just removed was in the list, until the focus moves on. */
  const [removedAt, setRemovedAt] = useState<{ index: number } | null>(null);
  /** A list read before a removal must not bring the term back. */
  const removed = useRef(new Set<number>());

  const focusMoved = useCallback(() => setRemovedAt(null), []);

  useEffect(() => {
    if (!shown) return;
    const controller = new AbortController();
    const finish = (list: HiddenTerm[] | null) => {
      if (controller.signal.aborted) return;
      setRetrying(false);
      setFailed(list === null);
      if (list) setTerms(list.filter(({ id }) => !removed.current.has(id)));
    };
    getHiddenTerms(controller.signal).then(
      (result) => finish(result.ok ? result.data.terms : null),
      () => finish(null),
    );
    return () => controller.abort();
  }, [shown, attempt]);

  function retry() {
    setRetrying(true);
    setAttempt((current) => current + 1);
  }

  /** Returns whether the term is gone. */
  async function remove({ id, value }: HiddenTerm) {
    setRemoving(true);
    setRemoveError("");
    let failure = "";
    try {
      const result = await removeHiddenTerm(id);
      if (!result.ok) failure = reason(result);
    } catch {
      failure = UNEXPECTED;
    }
    setRemoving(false);
    if (failure) {
      setRemoveError(`Não consegui deixar de ocultar "${value}". ${failure}`);
      return false;
    }
    removed.current.add(id);
    setRemovedAt({ index: terms.findIndex((term) => term.id === id) });
    setTerms((current) => current.filter((term) => term.id !== id));
    return true;
  }

  return {
    terms,
    failed,
    retrying,
    retry,
    removing,
    removeError,
    remove,
    removedAt,
    focusMoved,
  };
}

export type HiddenTermsState = ReturnType<typeof useHiddenTerms>;
