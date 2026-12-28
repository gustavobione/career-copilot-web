import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { isConnected, useClaudeStatus } from "@/app/perfil/importar/use-claude-status";
import { hideTerm } from "@/app/perfil/importar/hide-term";
import {
  importCv,
  readCvPdf,
  startDraft,
  type ApiError,
  type ApiResult,
  type CvText,
  type DraftSource,
} from "@/lib/api/browser";

// The same limits as the API. Above 5 MB it answers while the body is still going up,
// which a browser may report as a network failure.
const MAX_PDF_BYTES = 5 * 1024 * 1024;
const MAX_TEXT = 60_000;
const MAX_FILE_NAME = 200;

const UNEXPECTED = "Resposta inesperada da API.";
const OFFLINE = "A API não está rodando.";

export type Step = "choose" | "review" | "send";

export type CvFile = {
  id: number;
  name: string;
  file: File;
  read: "reading" | "ok" | "error";
  readError: string;
  /** What `/cv-import/pdf` answered, as the owner left it. */
  cv: CvText | null;
  status: "pending" | "sending" | "done" | "error";
  sendError: string;
};

export type ReadFile = CvFile & { cv: CvText };

/** Why the queue stopped before the end. */
export type Stop = { kind: "offline" | "canceled" } | { kind: "error"; message: string };

export function textError(text: string) {
  if (!text.trim()) return "O texto está vazio.";
  if (text.length > MAX_TEXT) return "O texto passa de 60 mil caracteres.";
  return "";
}

export function useCvImport() {
  const claude = useClaudeStatus();
  const router = useRouter();
  const [step, setStep] = useState<Step>("choose");
  const [from, setFrom] = useState<DraftSource>("EMPTY");
  const [chosen, setChosen] = useState<File[]>([]);
  const [files, setFiles] = useState<CvFile[]>([]);
  const [term, setTerm] = useState("");
  const [termMessage, setTermMessage] = useState("");
  /** Ids in the order they are sent, fixed when the send starts. */
  const [queue, setQueue] = useState<number[]>([]);
  const [running, setRunning] = useState(false);
  const [stop, setStop] = useState<Stop | null>(null);
  const [startError, setStartError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const nextId = useRef(0);
  const sending = useRef<AbortController | null>(null);

  const patch = (id: number, changes: Partial<CvFile>) =>
    setFiles((current) =>
      current.map((file) => (file.id === id ? { ...file, ...changes } : file)),
    );

  // One PDF at a time. As an effect, it resumes if the screen is hidden and shown again.
  const unread = files.find((file) => file.read === "reading");
  useEffect(() => {
    if (!unread) return;
    const controller = new AbortController();
    const finish = (changes: Partial<CvFile>) => {
      if (!controller.signal.aborted) patch(unread.id, changes);
    };
    readCvPdf(unread.file, controller.signal).then(
      (result) =>
        finish(
          result.ok
            ? { read: "ok", cv: result.data }
            : { read: "error", readError: reason(result) },
        ),
      () => finish({ read: "error", readError: UNEXPECTED }),
    );
    return () => controller.abort();
  }, [unread]);

  // Leaving the screen cancels the import.
  useEffect(() => () => sending.current?.abort(), []);

  useEffect(() => {
    if (!running) return;
    const confirm = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", confirm);
    return () => window.removeEventListener("beforeunload", confirm);
  }, [running]);

  function readChosen() {
    if (chosen.length > 0) {
      setFiles(
        chosen.map((file) => {
          const tooBig = file.size > MAX_PDF_BYTES;
          return {
            id: nextId.current++,
            name: file.name,
            file,
            read: tooBig ? "error" : "reading",
            readError: tooBig ? "O PDF tem mais de 5 MB." : "",
            cv: null,
            status: "pending",
            sendError: "",
          };
        }),
      );
      setChosen([]);
      setTermMessage("");
    }
    setStartError("");
    setStep("review");
  }

  function edit(id: number, changes: Partial<Pick<CvText, "text" | "lang">>) {
    setFiles((current) =>
      current.map((file) =>
        file.id === id && file.cv ? { ...file, cv: { ...file.cv, ...changes } } : file,
      ),
    );
  }

  function hide() {
    const value = term.trim();
    if (!value) return;
    const read = files.filter((file): file is ReadFile => file.cv !== null);
    const result = hideTerm(
      read.map((file) => ({ id: file.id, text: file.cv.text, hidden: file.cv.hidden })),
      value,
    );
    if (result.found) {
      const changed = new Map(result.files.map((file) => [file.id, file]));
      setFiles((current) =>
        current.map((file) => {
          const content = changed.get(file.id);
          if (!file.cv || !content) return file;
          return { ...file, cv: { ...file.cv, text: content.text, hidden: content.hidden } };
        }),
      );
      setTerm("");
    }
    const message = result.found ? `"${value}" foi ocultado.` : `Não achei "${value}" em nenhum CV.`;
    setTermMessage(message);
    setAnnouncement(message);
  }

  const ready = files.filter((file): file is ReadFile => file.cv !== null);
  const reading = unread !== undefined;
  const canSend =
    isConnected(claude.status) &&
    !running &&
    !reading &&
    ready.length > 0 &&
    ready.every((file) => !textError(file.cv.text));

  async function send() {
    if (!canSend) return;
    const controller = new AbortController();
    sending.current = controller;
    setRunning(true);
    setStartError("");
    setAnnouncement("Preparando o rascunho…");

    let failure = "";
    try {
      const result = await startDraft(from, controller.signal);
      if (!result.ok) failure = reason(result);
    } catch {
      failure = UNEXPECTED;
    }
    if (controller.signal.aborted || failure) {
      setRunning(false);
      setStartError(controller.signal.aborted ? "" : failure);
      setAnnouncement("");
      return;
    }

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
        patch(file.id, { status: "error", sendError: reason(result) });
      } catch {
        if (signal.aborted) patch(file.id, { status: "pending" });
        else patch(file.id, { status: "error", sendError: UNEXPECTED });
      }
    }

    if (signal.aborted && done < all.length) stopped = { kind: "canceled" };
    const count = `${done} de ${all.length} prontos.`;
    setStop(stopped);
    setAnnouncement(stopped?.kind === "canceled" ? `Envio cancelado. ${count}` : count);
    setRunning(false);
  }

  function queued() {
    return queue.flatMap((id) => ready.filter((file) => file.id === id));
  }

  function back() {
    setStep("choose");
    setTermMessage("");
    setAnnouncement("");
    // The page looked for a draft before a send started one.
    router.refresh();
  }

  function restart() {
    setFiles([]);
    setQueue([]);
    setStop(null);
    back();
  }

  return {
    claude,
    step,
    from,
    setFrom,
    chosen,
    setChosen,
    files,
    ready,
    reading,
    readChosen,
    edit,
    term,
    setTerm,
    termMessage,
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

type Failure = Extract<ApiResult<unknown>, { ok: false }>;

function reason(failure: Failure) {
  if (failure.kind === "offline") return OFFLINE;
  const { message, issues = [] } = failure.error;
  return [message, ...issues.map((issue) => issue.message)].join(" ");
}

/** These would fail for every other file too; the rest is about this file only. */
function stopFor(failure: Failure): Stop | null {
  if (failure.kind === "offline") return { kind: "offline" };
  const stops: ApiError["code"][] = ["LLM_LIMIT", "LLM_UNAVAILABLE"];
  return stops.includes(failure.error.code) ? { kind: "error", message: reason(failure) } : null;
}
