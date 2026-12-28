import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { reason, UNEXPECTED, type Failure } from "@/app/perfil/importar/failure";
import { isConnected, useClaudeStatus } from "@/app/perfil/importar/use-claude-status";
import { textError, useCvFiles, type ReadFile } from "@/app/perfil/importar/use-cv-files";
import { importCv, startDraft, type ApiError, type DraftSource } from "@/lib/api/browser";

const MAX_FILE_NAME = 200;

export type Step = "choose" | "review" | "send";

/** Where the CVs go: `DRAFT` adds to the review in progress, the others start one. */
export type Source = "DRAFT" | DraftSource;

/** Why the queue stopped before the end. */
export type Stop = { kind: "offline" | "canceled" } | { kind: "error"; message: string };

export function useCvImport(serverHasDraft: boolean) {
  const claude = useClaudeStatus();
  const router = useRouter();
  const cvFiles = useCvFiles();
  const { setFiles, patch, ready, reading } = cvFiles;
  const [step, setStep] = useState<Step>("choose");
  const [picked, setPicked] = useState<Source | null>(null);
  /** A draft started here, which the page may not know about yet. */
  const [drafted, setDrafted] = useState(false);
  /** Ids in the order they are sent, fixed when the send starts. */
  const [queue, setQueue] = useState<number[]>([]);
  const [running, setRunning] = useState(false);
  const [stop, setStop] = useState<Stop | null>(null);
  const [startError, setStartError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const sending = useRef<AbortController | null>(null);

  const hasDraft = serverHasDraft || drafted;
  // Starting over erases the review, so it has to be chosen.
  const fallback: Source = hasDraft ? "DRAFT" : "EMPTY";
  const from = picked === null || (picked === "DRAFT" && !hasDraft) ? fallback : picked;

  // Leaving the screen cancels the import.
  useEffect(() => () => sending.current?.abort(), []);

  useEffect(() => {
    if (!running) return;
    const confirm = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", confirm);
    return () => window.removeEventListener("beforeunload", confirm);
  }, [running]);

  function readChosen() {
    cvFiles.readChosen();
    setStartError("");
    setStep("review");
  }

  function hide() {
    const message = cvFiles.hide();
    if (message) setAnnouncement(message);
  }

  const canSend =
    isConnected(claude.status) &&
    !running &&
    !reading &&
    ready.length > 0 &&
    ready.every((file) => !textError(file.cv.text));

  /** Returns whether there is a draft to send to; says why when there is not. */
  async function prepareDraft(source: DraftSource, signal: AbortSignal) {
    setAnnouncement("Preparando o rascunho…");
    let failure = "";
    try {
      const result = await startDraft(source, signal);
      if (!result.ok) failure = reason(result);
    } catch {
      failure = UNEXPECTED;
    }
    if (signal.aborted || failure) {
      setRunning(false);
      setStartError(signal.aborted ? "" : failure);
      setAnnouncement("");
      return false;
    }
    setDrafted(true);
    // The next send adds to this draft unless chosen otherwise.
    setPicked(null);
    return true;
  }

  async function send() {
    if (!canSend) return;
    const controller = new AbortController();
    sending.current = controller;
    setRunning(true);
    setStartError("");
    if (from !== "DRAFT" && !(await prepareDraft(from, controller.signal))) return;

    // Portuguese first: the English version is matched against it.
    const ordered = [
      ...ready.filter((file) => file.cv.lang === "pt-BR"),
      ...ready.filter((file) => file.cv.lang !== "pt-BR"),
    ];
    setQueue(ordered.map((file) => file.id));
    setStep("send");
    await run(ordered, ordered, controller);
  }

  /** Sends what is not done yet. Never starts a draft again: it would erase what is ready. */
  async function retry() {
    if (running || !isConnected(claude.status)) return;
    const all = queued();
    const controller = new AbortController();
    sending.current = controller;
    setRunning(true);
    await run(
      all,
      all.filter((file) => file.status !== "done"),
      controller,
    );
  }

  async function run(all: ReadFile[], todo: ReadFile[], controller: AbortController) {
    const { signal } = controller;
    let done = all.length - todo.length;
    let failed = 0;
    let stopped: Stop | null = null;
    setStop(null);
    for (const file of todo) patch(file.id, { status: "pending", sendError: "" });

    for (const file of todo) {
      if (signal.aborted) break;
      patch(file.id, { status: "sending" });
      const position = all.findIndex((other) => other.id === file.id) + 1;
      setAnnouncement(`Organizando ${file.name} (${position} de ${all.length})…`);
      try {
        const result = await importCv(
          { ...file.cv, fileName: file.name.slice(-MAX_FILE_NAME) },
          signal,
        );
        if (result.ok) {
          done += 1;
          patch(file.id, { status: "done" });
          continue;
        }
        stopped = stopFor(result);
        if (stopped) {
          patch(file.id, { status: "pending" });
          if (result.kind === "error" && result.error.code === "LLM_UNAVAILABLE") claude.check();
          break;
        }
        failed += 1;
        patch(file.id, { status: "error", sendError: reason(result) });
      } catch {
        if (signal.aborted) {
          patch(file.id, { status: "pending" });
          continue;
        }
        failed += 1;
        patch(file.id, { status: "error", sendError: UNEXPECTED });
      }
    }

    if (signal.aborted && done < all.length) stopped = { kind: "canceled" };
    const errors = failed > 0 ? ` ${failed} com erro.` : "";
    const count = `${done} de ${all.length} prontos.${errors}`;
    setStop(stopped);
    setAnnouncement(stopped?.kind === "canceled" ? `Envio cancelado. ${count}` : count);
    setRunning(false);
  }

  function queued() {
    return queue.flatMap((id) => ready.filter((file) => file.id === id));
  }

  function back() {
    setStep("choose");
    cvFiles.clearTermMessage();
    setAnnouncement("");
    // The page looked for a draft before a send started one.
    router.refresh();
  }

  function restart() {
    setFiles([]);
    setQueue([]);
    setStop(null);
    setPicked(null);
    back();
  }

  return {
    ...cvFiles,
    claude,
    step,
    hasDraft,
    from,
    setFrom: setPicked,
    readChosen,
    hide,
    canSend,
    send,
    retry,
    cancel: () => sending.current?.abort(),
    queued: queued(),
    running,
    stop,
    startError,
    announcement,
    back,
    restart,
  };
}

export type CvImportState = ReturnType<typeof useCvImport>;

/** These would fail for every other file too; the rest is about this file only. */
function stopFor(failure: Failure): Stop | null {
  if (failure.kind === "offline") return { kind: "offline" };
  const stops: ApiError["code"][] = ["LLM_LIMIT", "LLM_UNAVAILABLE"];
  return stops.includes(failure.error.code) ? { kind: "error", message: reason(failure) } : null;
}
