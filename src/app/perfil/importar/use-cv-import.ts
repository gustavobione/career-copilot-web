import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { profileChangedAction } from "@/app/perfil/actions";
import { reason, UNEXPECTED, type Failure } from "@/lib/api/failure";
import { isConnected, useClaudeStatus } from "@/app/perfil/importar/use-claude-status";
import { textError, useCvFiles, type ReadFile } from "@/app/perfil/importar/use-cv-files";
import { useDraftChoice, type PageDraft } from "@/app/perfil/importar/use-draft-choice";
import { useHiddenTerms } from "@/app/perfil/importar/use-hidden-terms";
import {
  getDraft,
  importCv,
  startDraft,
  type ApiError,
  type DraftSource,
  type HiddenTerm,
} from "@/lib/api/browser";

const MAX_FILE_NAME = 200;
const GONE =
  "A revisão em andamento não existe mais: ela foi salva ou descartada. Escolha de novo onde colocar os CVs.";
const FOUND = "Há um rascunho em revisão que esta tela ainda não tinha visto. Escolha de novo onde colocar os CVs.";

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
  const [announcement, setAnnouncement] = useState("");
  const hidden = useHiddenTerms(step === "choose", setAnnouncement);
  // Past step 1, adding to the review stays the target even if the page now says there is
  // none: the import fails, and the screen says so, instead of quietly starting over.
  const from = step !== "choose" && draft.picked === "DRAFT" ? "DRAFT" : draft.from;
  /** Ids in the order they are sent, fixed when the send starts. */
  const [queue, setQueue] = useState<number[]>([]);
  const [running, setRunning] = useState(false);
  const [stop, setStop] = useState<Stop | null>(null);
  const [startError, setStartError] = useState("");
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

  async function takeBack(term: HiddenTerm) {
    if (!(await hidden.remove(term))) return;
    cvFiles.forgetTerm(term.value);
    setAnnouncement(`"${term.value}" deixou de ser ocultado.`);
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
      // The screen may be older than a review started elsewhere: starting would erase it.
      if (!draft.hasDraft) {
        const current = await getDraft(signal);
        if (current.ok) {
          draft.found();
          tellPerfil();
          backToChoose(FOUND);
          return false;
        }
        const missing = current.kind === "error" && current.error.code === "NOT_FOUND";
        // One that cannot be read was already announced as going to be replaced.
        if (!missing && !(draft.unreadable && current.kind === "error")) {
          abandon(reason(current));
          setAnnouncement("");
          return false;
        }
      }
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
    tellPerfil();
    return true;
  }

  /**
   * The review was saved or discarded on another screen: nothing more is sent, and the
   * owner chooses again, so that no empty one later replaces the whole profile.
   */
  function chooseAgain() {
    draft.gone();
    // What was sent went to the review that is gone: sending it again is not wanted.
    setFiles((current) =>
      current
        .filter((file) => file.status !== "done")
        .map((file) => ({ ...file, status: "pending", sendError: "" })),
    );
    backToChoose(GONE);
  }

  /** What was known about the review was wrong: the owner chooses again, told why. */
  function backToChoose(why: string) {
    setQueue([]);
    setStop(null);
    setRunning(false);
    setStep("choose");
    cvFiles.clearTermMessage();
    setGone(why);
    setAnnouncement(why);
    router.refresh();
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
        if (result.kind === "error" && result.error.code === "NOT_FOUND") return chooseAgain();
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
    hiddenTerms: hidden,
    takeBack,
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

/** The Perfil screen, kept alive, has to show the review. Nothing here waits for it. */
function tellPerfil() {
  void profileChangedAction().catch(() => {});
}

/** These would fail for every other file too; the rest is about this file only. */
function stopFor(failure: Failure): Stop | null {
  if (failure.kind === "offline") return { kind: "offline" };
  const stops: ApiError["code"][] = ["LLM_LIMIT", "LLM_UNAVAILABLE"];
  return stops.includes(failure.error.code) ? { kind: "error", message: reason(failure) } : null;
}
