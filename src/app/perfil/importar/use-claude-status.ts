import { useCallback, useEffect, useState } from "react";
import { getLlmStatus, type ApiResult, type LlmStatus } from "@/lib/api/browser";

/** `null` while asking. */
export type ClaudeStatus = ApiResult<LlmStatus> | null;

export const isConnected = (status: ClaudeStatus) => !!status?.ok && status.data.connected;

/** Asked from the browser, so it can be asked again without reloading the page. */
export function useClaudeStatus() {
  const [status, setStatus] = useState<ClaudeStatus>(null);
  const [attempt, setAttempt] = useState(0);
  const check = useCallback(() => {
    setStatus(null);
    setAttempt((current) => current + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getLlmStatus(controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setStatus(result);
      },
      () => {
        if (!controller.signal.aborted) setStatus(unexpected);
      },
    );
    return () => controller.abort();
  }, [attempt]);

  // The owner signs in somewhere else and comes back to this window.
  const disconnected = status !== null && !isConnected(status);
  useEffect(() => {
    if (!disconnected) return;
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, [disconnected, check]);

  // Whether it was asked again: the button then stays while the answer comes.
  return { status, check, asked: attempt > 0 };
}

const unexpected: ClaudeStatus = {
  ok: false,
  kind: "error",
  status: 0,
  error: { code: "INTERNAL", message: "Resposta inesperada da API." },
};
