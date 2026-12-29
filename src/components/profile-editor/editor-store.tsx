"use client";

import { createContext, useContext, useId, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { draftReducer, type DraftAction } from "@/components/profile-editor/draft-state";
import { adjustIssues, type Issue } from "@/components/profile-editor/issues";
import type { ProfileDraft, ProfileDraftView } from "@/lib/api/browser";

/** Only `ready` takes changes; `done` and `gone` have no draft left to write to. */
export type Phase = "ready" | "publishing" | "discarding" | "done" | "gone";
export type SaveStatus = "idle" | "saving" | "saved" | "failed";

export type EditorState = {
  draft: ProfileDraft | null;
  issues: Issue[];
  phase: Phase;
  save: SaveStatus;
  saveError: string;
  /** Counts the changes; they differ while something is not saved. */
  revision: number;
  savedRevision: number;
};

export type EditorStore = ReturnType<typeof createEditorStore>;

/** The state of one open editor. The object never changes: components read slices of it. */
export function createEditorStore(view: ProfileDraftView | null) {
  const listeners = new Set<() => void>();
  let state = loaded(view);
  /** The server's draft as last heard, to tell when someone else changed it. */
  let baseline = JSON.stringify(view?.draft);
  /** Changes not yet in an answer, to replay over its issues. */
  let log: { revision: number; action: DraftAction }[] = [];

  function patch(change: Partial<EditorState>) {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  }

  /** The server answers with new lists even when they say the same. */
  const kept = (next: Issue[]) =>
    JSON.stringify(next) === JSON.stringify(state.issues) ? state.issues : next;

  return {
    get: () => state,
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
      patch({ draft, revision, issues: adjustIssues(state.issues, action), save: "saving" });
    },
    /** The server took the draft of `revision`. Its draft never replaces the one being edited. */
    confirm(revision: number, answer: ProfileDraftView) {
      baseline = JSON.stringify(answer.draft);
      log = log.filter((entry) => entry.revision > revision);
      patch({
        savedRevision: revision,
        issues: kept(log.reduce((issues, { action }) => adjustIssues(issues, action), answer.issues)),
        save: state.revision === revision ? "saved" : "saving",
        saveError: "",
      });
    },
    /** A new read of the same draft: only what is pending may differ. */
    refresh(issues: Issue[]) {
      patch({ issues: kept(issues) });
    },
    /** Starts over with what the server has. */
    load(next: ProfileDraftView | null) {
      baseline = JSON.stringify(next?.draft);
      log = [];
      patch(loaded(next));
    },
    isServerDraft: (draft: ProfileDraft) => JSON.stringify(draft) === baseline,
  };
}

function loaded(view: ProfileDraftView | null): EditorState {
  return {
    draft: view?.draft ?? null,
    issues: view?.issues ?? [],
    phase: "ready",
    save: "idle",
    saveError: "",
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
