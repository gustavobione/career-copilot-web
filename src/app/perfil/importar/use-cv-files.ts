// The chosen PDFs: reading them on the PC and what the owner changes before sending.
import { useEffect, useRef, useState } from "react";
import { reason, UNEXPECTED } from "@/app/perfil/importar/failure";
import { cleanTerm, hideTerm, showTerms, termKey } from "@/app/perfil/importar/hide-term";
import { readCvPdf, type CvText } from "@/lib/api/browser";

// The same limits as the API. Above 5 MB it answers while the body is still going up,
// which a browser may report as a network failure.
const MAX_PDF_BYTES = 5 * 1024 * 1024;
const MAX_TEXT = 60_000;

export type CvFile = {
  id: number;
  name: string;
  file: File;
  read: "reading" | "ok" | "error";
  readError: string;
  /** Whether reading it was asked again. */
  retried: boolean;
  /** What `/cv-import/pdf` answered, as the owner left it. */
  cv: CvText | null;
  status: "pending" | "sending" | "done" | "error";
  sendError: string;
};

export type ReadFile = CvFile & { cv: CvText };

export const tooBig = (file: File) => file.size > MAX_PDF_BYTES;

export function textError(text: string) {
  if (!text.trim()) return "O texto está vazio.";
  if (text.length > MAX_TEXT) return "O texto passa de 60 mil caracteres.";
  return "";
}

export function useCvFiles() {
  const [chosen, setChosen] = useState<File[]>([]);
  const [files, setFiles] = useState<CvFile[]>([]);
  const [term, setTerm] = useState("");
  const [termMessage, setTermMessage] = useState("");
  /** Everything hidden so far: a PDF read later must hide it too. */
  const terms = useRef<string[]>([]);
  /** The keys of the terms taken back: a read asked before that still hides them. */
  const takenBack = useRef(new Set<string>());
  const nextId = useRef(0);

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
            ? { read: "ok", cv: terms.current.reduce(hideIn, showTerms(result.data, takenBack.current)) }
            : { read: "error", readError: reason(result) },
        ),
      () => finish({ read: "error", readError: UNEXPECTED }),
    );
    return () => controller.abort();
  }, [unread]);

  /** Takes the new choice, if there is one, in place of the list. */
  function readChosen() {
    if (chosen.length === 0) return;
    setFiles(
      chosen.map((file) => ({
        id: nextId.current++,
        name: file.name,
        file,
        read: tooBig(file) ? "error" : "reading",
        readError: tooBig(file) ? "O PDF tem mais de 5 MB." : "",
        retried: false,
        cv: null,
        status: "pending",
        sendError: "",
      })),
    );
    setChosen([]);
    setTermMessage("");
  }

  function retryRead(id: number) {
    patch(id, { read: "reading", readError: "", retried: true });
  }

  function edit(id: number, changes: Partial<Pick<CvText, "text" | "lang">>) {
    setFiles((current) =>
      current.map((file) =>
        file.id === id && file.cv ? { ...file, cv: { ...file.cv, ...changes } } : file,
      ),
    );
  }

  /** "Ocultar também": returns what to tell the owner, or `""` for an empty term. */
  function hide() {
    const value = cleanTerm(term);
    if (!value) return "";
    const found = files.some((file) => file.cv && hideTerm([file.cv], value).found);
    terms.current.push(value);
    takenBack.current.delete(termKey(value));
    setFiles((current) =>
      current.map((file) => (file.cv ? { ...file, cv: hideIn(file.cv, value) } : file)),
    );
    // The term is in the list now, found or not, and the message names it.
    setTerm("");
    const message = found
      ? `"${value}" foi ocultado.`
      : `Não achei "${value}" em nenhum CV. Se estiver no seu perfil, também não será enviado.`;
    setTermMessage(message);
    return message;
  }

  /** A term taken back shows again, in the files not sent yet and in those read from now on. */
  function forgetTerm(value: string) {
    const key = termKey(value);
    terms.current = terms.current.filter((term) => termKey(term) !== key);
    takenBack.current.add(key);
    setFiles((current) =>
      current.map((file) =>
        file.cv && file.status !== "done"
          ? { ...file, cv: showTerms(file.cv, new Set([key])) }
          : file,
      ),
    );
  }

  return {
    chosen,
    setChosen,
    files,
    setFiles,
    patch,
    ready: files.filter((file): file is ReadFile => file.cv !== null),
    reading: unread !== undefined,
    readChosen,
    retryRead,
    edit,
    term,
    setTerm,
    termMessage,
    clearTermMessage: () => setTermMessage(""),
    hide,
    forgetTerm,
  };
}

function hideIn(cv: CvText, term: string) {
  return hideTerm([cv], term).files[0];
}
