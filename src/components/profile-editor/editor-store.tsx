"use client";

import { createContext, useContext, useId, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { draftReducer, type DraftAction } from "@/components/profile-editor/draft-state";
import { adjustIssues, type Issue } from "@/components/profile-editor/issues";
import type { ProfileDraft, ProfileDraftView } from "@/lib/api/browser";

/**
 * Only `ready` takes changes; `done` and `gone` have no draft left to write to. In
 * `conflict` the server has another draft, and the owner chooses which one stays.
 */
export type Phase = "ready" | "publishing" | "discarding" | "conflict" | "done" | "gone";
export type SaveStatus = "idle" | "saving" | "saved" | "failed";

export type EditorState = {
  draft: ProfileDraft | null;
  issues: Issue[];
  phase: Phase;
  save: SaveStatus;
  saveError: string;
  /** Said once, politely, when the screen did something on its own. */
  notice: string;
  /** Counts the changes; they differ while something is not saved. */
  revision: number;
  savedRevision: number;
};

export type EditorStore = ReturnType<typeof createEditorStore>;

/** A save on its way, or whose answer never arrived. */
export type Sending = { version: string; draft: ProfileDraft; revision: number };

/** What came of reading the server's draft again. */
export type Outcome = "same" | "adopted" | "loaded" | "conflict";

const UPDATED = "O rascunho foi atualizado.";

/** The state of one open editor. The object never changes: components read slices of it. */
export function createEditorStore(view: ProfileDraftView | null) {
  const listeners = new Set<() => void>();
  let state = loaded(view);
  /** The server's version as last heard: another one means someone else wrote. */
  let version = view?.version ?? "";
  /** Sent and not answered yet: the server may have any of them. */
  let unanswered: Sending[] = [];
  /** The server's draft while the owner chooses. */
  let theirs: ProfileDraftView | null = null;
  /** Changes not yet in an answer, to replay over its issues. */
  let log: { revision: number; action: DraftAction }[] = [];

  function patch(change: Partial<EditorState>) {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  }

  /** The server answers with new lists even when they say the same. */
  const kept = (next: Issue[]) =>
    JSON.stringify(next) === JSON.stringify(state.issues) ? state.issues : next;

  /** The server took the draft of `revision`. Its draft never replaces the one being edited. */
  function confirm(revision: number, answer: ProfileDraftView) {
    version = answer.version;
    unanswered = [];
    theirs = null;
    log = log.filter((entry) => entry.revision > revision);
    patch({
      savedRevision: revision,
      issues: kept(log.reduce((issues, { action }) => adjustIssues(issues, action), answer.issues)),
      save: state.revision === revision ? "saved" : "saving",
      saveError: "",
      ...(state.phase === "conflict" && { phase: "ready" }),
    });
  }

  /** Starts over with what the server has. */
  function load(next: ProfileDraftView | null, notice = "") {
    version = next?.version ?? "";
    unanswered = [];
    theirs = null;
    log = [];
    patch({ ...loaded(next), notice });
  }

  return {
    get: () => state,
    version: () => version,
    confirm,
    load,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    patch,
    dispatch(action: DraftAction) {
      if (state.phase !== "ready" || !state.draft) return;
      const draft = draftReducer(state.draft, action);
      if (draft === state.draft) return;
      const revision = state.revision + 1;
      log.push({ revision, action });
      patch({ draft, revision, issues: adjustIssues(state.issues, action), save: "saving", notice: "" });
    },
    /** What to write now. It is remembered until an answer says what became of it. */
    send(): Sending | null {
      if (!state.draft) return null;
      const sending = { version, draft: state.draft, revision: state.revision };
      unanswered.push(sending);
      return sending;
    },
    /** The server answered that it did not take it. */
    refused(sending: Sending) {
      unanswered = unanswered.filter((other) => other !== sending);
    },
    /**
     * The server's draft, read again. What was typed is never dropped, and what was written
     * elsewhere is never erased: when both exist, the phase becomes `conflict`.
     */
    reconcile(next: ProfileDraftView): Outcome {
      const { draft, revision, savedRevision } = state;
      const unsaved = revision !== savedRevision;
      if (next.version === version) {
        if (!unsaved) patch({ issues: kept(next.issues) });
        return "same";
      }
      // A save that arrived, though its answer did not.
      const arrived = unanswered.findLast((sending) => same(sending.draft, next.draft));
      if (arrived || same(draft, next.draft)) {
        confirm(arrived?.revision ?? revision, next);
        return "adopted";
      }
      if (!unsaved) {
        load(next, UPDATED);
        return "loaded";
      }
      theirs = next;
      patch({ phase: "conflict", save: "idle", saveError: "", notice: "" });
      return "conflict";
    },
    /** Drops what was not saved. */
    takeTheirs() {
      if (theirs) load(theirs);
    },
    /** What was typed goes over the version just read; the autosave still has to send it. */
    keepMine() {
      if (!theirs) return;
      version = theirs.version;
      unanswered = [];
      theirs = null;
      patch({ phase: "ready", save: "saving" });
    },
  };
}

/** Equal content, whatever the order of the keys. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  const [left, right] = [a, b] as Record<string, unknown>[];
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) => same(left[key], right[key]));
}

function loaded(view: ProfileDraftView | null): EditorState {
  return {
    draft: view?.draft ?? null,
    issues: view?.issues ?? [],
    phase: "ready",
    save: "idle",
    saveError: "",
    notice: "",
    revision: 0,
    savedRevision: 0,
  };
}

const EditorContext = createContext<{ store: EditorStore; idPrefix: string } | null>(null);

export function EditorProvider({ store, children }: { store: EditorStore; children: ReactNode }) {
  const idPrefix = useId();
  const value = useMemo(() => ({ store, idPrefix }), [store, idPrefix]);
  return <EditorContext value={value}>{children}</EditorContext>;
}

export function useEditor() {
  const editor = useContext(EditorContext);
  if (!editor) throw new Error("Outside of the editor.");
  return editor;
}

/** Re-renders only when the slice changes, so `select` must not build a new value. */
export function useStoreSlice<T>(store: EditorStore, select: (state: EditorState) => T) {
  const snapshot = () => select(store.get());
  return useSyncExternalStore(store.subscribe, snapshot, snapshot);
}

export function useSlice<T>(select: (state: EditorState) => T) {
  return useStoreSlice(useEditor().store, select);
}
