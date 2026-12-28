import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { reason, UNEXPECTED, type Failure } from "@/app/perfil/importar/failure";
import { isConnected, useClaudeStatus } from "@/app/perfil/importar/use-claude-status";
import { textError, useCvFiles, type ReadFile } from "@/app/perfil/importar/use-cv-files";
import { useDraftChoice, type PageDraft } from "@/app/perfil/importar/use-draft-choice";
import {
  getProfileDraft,
  importCv,
  startDraft,
  type ApiError,
  type DraftSource,
} from "@/lib/api/browser";

const MAX_FILE_NAME = 200;
const GONE =
  "A revisão em andamento não existe mais: ela foi salva ou descartada. Escolha de novo onde colocar os CVs.";

export type Step = "choose" | "review" | "send";

/** Why the queue stopped before the end. */
export type Stop = { kind: "offline" | "canceled" } | { kind: "error"; message: string };

export function useCvImport(page: PageDraft) {
  const claude = useClaudeStatus();
  const router = useRouter();
  const draft = useDraftChoice(page);
  const cvFiles = useCvFiles();
  const { setFiles, patch, ready, reading } = cvFiles;
  const [step, setStep] = useState<Step>("choose");
  // Past step 1, adding to the review stays the target even if the page now says there is
  // none: the send asks, and says so, instead of quietly starting over.
  const from = step !== "choose" && draft.picked === "DRAFT" ? "DRAFT" : draft.from;
  /** Ids in the order they are sent, fixed when the send starts. */
  const [queue, setQueue] = useState<number[]>([]);
  const [running, setRunning] = useState(false);
  const [stop, setStop] = useState<Stop | null>(null);
  const [startError, setStartError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const sending = useRef<AbortController | null>(null);
  /** The message of a review that is gone, until the owner goes on. */
  const [gone, setGone] = useState("");

  // Leaving the screen cancels the import.
  useEffect(() => () => sending.current?.abort(), []);

  useEffect(() => {
    if (!running) return;
    const confirm = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", confirm);
    return () => window.removeEventListener("beforeunload", confirm);
  }, [running]);

  function readChosen() {
    if (from === "DRAFT") draft.setFrom("DRAFT");
    cvFiles.readChosen();
    setStartError("");
    setGone("");
    setAnnouncement("");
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

  /** Ends a send before anything goes out, saying why unless it was canceled. */
  function abandon(failure: string) {
    setRunning(false);
    setStartError(failure);
  }

  /** Starts the draft to send to. Returns whether there is one. */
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
      abandon(signal.aborted ? "" : failure);
      setAnnouncement("");
      return false;
    }
    draft.started();
    return true;
  }

  /**
   * Adding to a review that was saved or discarded elsewhere would go into an empty one,
   * which would later replace the whole profile. So it is asked for before each send.
   */
  async function draftStillThere(signal: AbortSignal) {
    let failure = "";
    try {
      const result = await getProfileDraft(signal);
      if (!signal.aborted) {
        if (result.ok) {
          draft.exists();
          return true;
        }
        if (result.kind === "error" && result.error.code === "NOT_FOUND") {
          chooseAgain();
          return false;
        }
        failure = reason(result);
      }
    } catch {
      failure = UNEXPECTED;
    }
    abandon(signal.aborted ? "" : failure);
    return false;
  }

  function chooseAgain() {
    draft.gone();
    // What was sent went to the review that is gone: sending it again is not wanted.
    setFiles((current) =>
      current
        .filter((file) => file.status !== "done")
        .map((file) => ({ ...file, status: "pending", sendError: "" })),
    );
    setQueue([]);
    setStop(null);
    setRunning(false);
    setStep("choose");
    cvFiles.clearTermMessage();
    setGone(GONE);
    setAnnouncement(GONE);
    router.refresh();
  }

  async function send() {
    if (!canSend) return;
    const controller = new AbortController();
    sending.current = controller;
    setRunning(true);
    setStartError("");
    const goOn =
      from === "DRAFT"
        ? await draftStillThere(controller.signal)
        : await prepareDraft(from, controller.signal);
    if (!goOn) return;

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
    setStartError("");
    if (!(await draftStillThere(controller.signal))) return;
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
    setStartError("");
    draft.forgetPick();
    back();
  }

  return {
    ...cvFiles,
    claude,
    step,
    hasDraft: draft.hasDraft,
    draftUnreadable: draft.unreadable,
    from,
    setFrom: draft.setFrom,
    gone,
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
