import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { flushSync } from "react-dom";
import { profileChangedAction } from "@/app/perfil/actions";
import { createEditorStore, useStoreSlice } from "@/components/profile-editor/editor-store";
import { useAutosave } from "@/components/profile-editor/use-autosave";
import {
  discardDraft,
  getDraft,
  publishDraft,
  startDraft,
  type ProfileDraftView,
} from "@/lib/api/browser";
import { reason, UNEXPECTED, type Failure } from "@/lib/api/failure";

/** What the page read on the server: it only seeds the editor. */
export type EditorPage = {
  view: ProfileDraftView | null;
  failure: Failure | null;
  hasProfile: boolean;
};

/**
 * One open editor: its state, and what reads and ends the draft. Next.js keeps the screen
 * alive while hidden, so every time it shows, it reads the draft the server has now.
 */
export function useEditorSession(page: EditorPage) {
  const [store] = useState(() => createEditorStore(page.view));
  const autosave = useAutosave(store);
  const router = useRouter();
  const [failure, setFailure] = useState(page.failure);
  const [actionError, setActionError] = useState("");
  const [published, setPublished] = useState(false);
  const visible = useRef(false);

  const hasDraft = useStoreSlice(store, (state) => state.draft !== null);

  useEffect(() => {
    visible.current = true;
    let hidden = false;

    async function reload() {
      const busy = () => ["publishing", "discarding"].includes(store.get().phase);
      if (busy()) return;
      await autosave.hold();
      if (hidden) return;
      const asked = store.get().phase;
      const result = await getDraft().catch(() => null);
      // Published or discarded meanwhile: the answer is about a draft that may be gone.
      if (hidden || store.get().phase !== asked) return;
      const { draft, phase, revision, savedRevision } = store.get();
      const unsaved = revision !== savedRevision;

      if (result?.ok) {
        setFailure(null);
        const { data } = result;
        // Another draft than the one last heard of: imported or edited somewhere else.
        if (!draft || phase !== "ready" || !store.isServerDraft(data.draft)) store.load(data);
        else if (!unsaved) store.patch({ issues: data.issues });
      } else if (result?.kind === "error" && result.error.code === "NOT_FOUND") {
        setFailure(null);
        // Never drops what was typed without saying so.
        if (unsaved && phase === "ready") store.patch({ phase: "gone" });
        else store.load(null);
      } else if (!draft) {
        setFailure(result);
      }
      autosave.release();
    }

    void reload();
    return () => {
      // An old failure must not be there when the screen shows again.
      setActionError("");
      hidden = true;
      visible.current = false;
    };
  }, [store, autosave]);

  /** Nothing of this draft may be written any more. */
  async function finish() {
    store.patch({ phase: "done", savedRevision: store.get().revision });
    // Only to refresh the other screens: what was asked for is already done.
    await profileChangedAction().catch(() => {});
    if (visible.current) router.push("/perfil");
  }

  async function start() {
    setActionError("");
    const result = await startDraft("PROFILE").catch(() => null);
    if (result?.ok) {
      setPublished(false);
      // The button goes away with the empty screen: on to the first field.
      flushSync(() => store.load(result.data));
      document.querySelector<HTMLElement>('[data-path="identity.name"]')?.focus();
    } else setActionError(result ? reason(result) : UNEXPECTED);
  }

  /** Returns `false` when something is still pending in the draft. */
  async function publish() {
    if (store.get().phase !== "ready") return true;
    setActionError("");
    store.patch({ phase: "publishing" });
    const saved = await autosave.flush();
    // Rendered at once: a disabled field cannot take the focus.
    const reopen = () => flushSync(() => store.patch({ phase: "ready" }));
    if (!saved || store.get().phase !== "publishing") {
      if (store.get().phase === "publishing") reopen();
      return true;
    }
    if (store.get().issues.length > 0) {
      reopen();
      return false;
    }

    const result = await publishDraft().catch(() => null);
    if (result?.ok) {
      setPublished(true);
      await finish();
      return true;
    }
    if (result?.kind === "error" && result.error.code === "NOT_FOUND") {
      store.patch({ phase: "gone" });
      return true;
    }
    const issues = result?.kind === "error" ? (result.error.issues ?? []) : [];
    if (issues.length > 0) store.patch({ issues });
    else setActionError(result ? reason(result) : UNEXPECTED);
    reopen();
    return issues.length === 0;
  }

  async function discard() {
    setActionError("");
    store.patch({ phase: "discarding" });
    await autosave.hold();
    const result = await discardDraft().catch(() => null);
    if (result?.ok) {
      setFailure(null);
      await finish();
      return;
    }
    store.patch({ phase: "ready" });
    autosave.release();
    setActionError(result ? reason(result) : UNEXPECTED);
  }

  return {
    store,
    autosave,
    hasDraft,
    failure,
    actionError,
    hasProfile: published || page.hasProfile,
    start,
    publish,
    discard,
  };
}

export type EditorSession = ReturnType<typeof useEditorSession>;
