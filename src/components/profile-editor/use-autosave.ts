import { useEffect, useState } from "react";
import type { EditorStore } from "@/components/profile-editor/editor-store";
import { getDraft, saveDraft } from "@/lib/api/browser";
import { reason, UNEXPECTED } from "@/lib/api/failure";

const DELAY = 800;

/** Writes the draft to the API: 800 ms after the last change, one call at a time. */
export function createAutosave(store: EditorStore) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight: Promise<void> | null = null;
  let held = false;
  let holds = 0;

  const unsaved = () => store.get().revision !== store.get().savedRevision;
  // After publishing or discarding, a late write would bring the draft back.
  const writable = () => ["ready", "publishing"].includes(store.get().phase);

  const confirmLeave = (event: BeforeUnloadEvent) => event.preventDefault();
  function guard() {
    // In a conflict nothing is sent, but what was typed is still only here.
    if (unsaved() && (writable() || store.get().phase === "conflict")) window.addEventListener("beforeunload", confirmLeave);
    else window.removeEventListener("beforeunload", confirmLeave);
  }

  function cancelTimer() {
    clearTimeout(timer);
    timer = undefined;
  }

  /** Returns whether the server took it, so that what changed since can go. */
  async function send() {
    const sending = store.send();
    if (!sending) return false;
    store.patch({ save: "saving" });
    let error = UNEXPECTED;
    try {
      const result = await saveDraft(sending.version, sending.draft);
      if (result.ok) {
        store.confirm(sending.revision, result.data);
        return true;
      }
      // Refused; after any other error it may still have been written.
      if (result.kind === "error" && result.status < 500) store.refused(sending);
      if (result.kind === "error" && result.error.code === "NOT_FOUND") {
        store.patch({ phase: "gone" });
        return false;
      }
      if (result.kind === "error" && result.error.code === "CONFLICT") return await readAgain();
      error = reason(result);
    } catch {
      // An answer that could not be read: the same as any other failure.
    }
    store.patch({ save: "failed", saveError: error });
    return false;
  }

  /** The draft is not the version sent: finds out what the server has. */
  async function readAgain() {
    const read = await getDraft();
    // A discard is waiting for this call: the draft goes anyway.
    if (!writable()) return false;
    if (read.ok) {
      const outcome = store.reconcile(read.data);
      if (outcome !== "same") return outcome !== "conflict";
    } else if (read.kind === "error" && read.error.code === "NOT_FOUND") {
      store.patch({ phase: "gone" });
      return false;
    }
    store.patch({ save: "failed", saveError: read.ok ? UNEXPECTED : reason(read) });
    return false;
  }

  function save() {
    if (inFlight || held || !unsaved() || !writable()) return;
    inFlight = send().then((saved) => {
      inFlight = null;
      guard();
      // What changed meanwhile goes now, unless the owner is still typing.
      if (saved && timer === undefined) save();
    });
  }

  async function idle() {
    while (inFlight) await inFlight;
  }

  function release() {
    held = false;
    if (timer === undefined) save();
  }

  return {
    /** Follows the changes of the store until the returned function is called. */
    watch() {
      let seen = store.get().revision;
      return store.subscribe(() => {
        const { revision } = store.get();
        if (revision !== seen) {
          cancelTimer();
          if (revision > seen) {
            timer = setTimeout(() => {
              timer = undefined;
              save();
            }, DELAY);
          }
          seen = revision;
        }
        guard();
      });
    },
    /** Saves now what is pending. Returns whether nothing is left unsaved. */
    async flush() {
      held = false;
      cancelTimer();
      await idle();
      save();
      await idle();
      guard();
      return !unsaved() && store.get().phase !== "gone";
    },
    /**
     * Stops sending, and waits for the call already made. Returns what starts it again,
     * which does nothing once another hold was asked for.
     */
    async hold() {
      const mine = ++holds;
      held = true;
      cancelTimer();
      await idle();
      return () => {
        if (mine === holds) release();
      };
    },
  };
}

export type Autosave = ReturnType<typeof createAutosave>;

/** The autosave of an editor. Leaving the screen saves at once. */
export function useAutosave(store: EditorStore) {
  const [autosave] = useState(() => createAutosave(store));
  useEffect(() => {
    const stop = autosave.watch();
    return () => {
      stop();
      void autosave.flush();
    };
  }, [autosave]);
  return autosave;
}
