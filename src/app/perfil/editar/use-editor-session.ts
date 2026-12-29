import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { flushSync } from "react-dom";
import { profileChangedAction } from "@/app/perfil/actions";
import { openProfileDraft } from "@/app/perfil/open-draft";
import { createEditorStore, useStoreSlice } from "@/components/profile-editor/editor-store";
import { useAutosave } from "@/components/profile-editor/use-autosave";
import {
  discardDraft,
  getDraft,
  getProfile,
  publishDraft,
  type ProfileDraftView,
} from "@/lib/api/browser";
import { reason, UNEXPECTED, type Failure } from "@/lib/api/failure";

const CHANGED = "O rascunho mudou. Confira antes de salvar.";
const ALREADY = "Já havia um rascunho em andamento.";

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
  /** The question before writing over a profile; `readable`: it can be downloaded. */
  const [overwrite, setOverwrite] = useState<{ readable: boolean } | null>(null);
  const visible = useRef(false);

  const hasDraft = useStoreSlice(store, (state) => state.draft !== null);

  useEffect(() => {
    visible.current = true;
    let hidden = false;

    const busy = () => ["publishing", "discarding"].includes(store.get().phase);

    async function reload() {
      if (busy()) return;
      const release = await autosave.hold();
      try {
        // A publish or a discard may have begun while the save in flight ended.
        if (!hidden && !busy()) await readAgain();
      } finally {
        release();
      }
    }

    async function readAgain() {
      const asked = store.get().phase;
      const known = store.version();
      const result = await getDraft().catch(() => null);
      // Published or discarded meanwhile: the answer is about a draft that may be gone.
      // Saved meanwhile: it is older than what is on the screen.
      if (hidden || store.get().phase !== asked || store.version() !== known) return;
      const { draft, phase, revision, savedRevision } = store.get();

      if (result?.ok) {
        setFailure(null);
        if (!draft || phase === "done" || phase === "gone") store.load(result.data);
        else store.reconcile(result.data);
      } else if (result?.kind === "error" && result.error.code === "NOT_FOUND") {
        setFailure(null);
        // Never drops what was typed without saying so.
        if (revision !== savedRevision && ["ready", "conflict"].includes(phase)) store.patch({ phase: "gone" });
        else store.load(null);
      } else if (!draft) {
        setFailure(result);
      }
    }

    void reload();
    return () => {
      // An old failure must not be there when the screen shows again.
      setActionError("");
      setOverwrite(null);
      store.patch({ notice: "" });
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

  /** Shows a draft where there was none. */
  function open(view: ProfileDraftView, notice = "") {
    setPublished(false);
    // The button goes away with the empty screen: on to the first field.
    flushSync(() => store.load(view));
    document.querySelector<HTMLElement>('[data-path="identity.name"]')?.focus();
    // After the screen is there, so that it is announced.
    if (notice) store.patch({ notice });
  }

  async function start() {
    setActionError("");
    const opened = await openProfileDraft();
    if (!opened.ok) return setActionError(opened.message);
    open(opened.view, opened.existed ? ALREADY : "");
    // The Perfil screen, kept alive, has to show the review.
    void profileChangedAction().catch(() => {});
  }

  // Rendered at once: a disabled field cannot take the focus.
  const reopen = () => flushSync(() => store.patch({ phase: "ready" }));

  /**
   * Locks the fields and saves what is left. "stopped": the save failed or the review is not
   * open any more; "missing": something is still pending, and the fields are open again.
   */
  async function settle() {
    setActionError("");
    store.patch({ phase: "publishing" });
    const saved = await autosave.flush();
    if (!saved || store.get().phase !== "publishing") {
      if (store.get().phase === "publishing") reopen();
      return "stopped";
    }
    if (store.get().issues.length === 0) return "ready";
    reopen();
    return "missing";
  }

  /**
   * Publishes, asking first if there is a profile to be written over. Returns `false` when
   * something is still pending in the draft.
   */
  async function publish() {
    if (store.get().phase !== "ready") return true;
    const settled = await settle();
    if (settled !== "ready") return settled === "stopped";

    // Read now: the page may be older than the profile.
    const profile = await getProfile().catch(() => null);
    if (store.get().phase !== "publishing") return true;
    if (profile?.ok === false && profile.kind === "error" && profile.error.code === "NOT_FOUND") {
      return send();
    }
    reopen();
    // Not knowing is not "there is none": it asks too.
    if (visible.current) setOverwrite({ readable: profile?.ok === true });
    return true;
  }

  /** The answer to the question was yes. Returns as `publish` does. */
  async function confirmPublish() {
    setOverwrite(null);
    if (store.get().phase !== "ready") return true;
    const settled = await settle();
    if (settled !== "ready") return settled === "stopped";
    return send();
  }

  async function send() {
    const result = await publishDraft(store.version()).catch(() => null);
    if (result?.ok) {
      setPublished(true);
      await finish();
      return true;
    }
    if (result?.kind === "error" && result.error.code === "NOT_FOUND") {
      store.patch({ phase: "gone" });
      return true;
    }
    if (result?.kind === "error" && result.error.code === "CONFLICT") {
      await showNewest();
      return true;
    }
    const issues = result?.kind === "error" ? (result.error.issues ?? []) : [];
    if (issues.length > 0) store.patch({ issues });
    else setActionError(result ? reason(result) : UNEXPECTED);
    reopen();
    return issues.length === 0;
  }

  /** What was about to be published is not the draft any more: show it, publish nothing. */
  async function showNewest() {
    const read = await getDraft().catch(() => null);
    if (read?.ok) {
      store.load(read.data);
      setActionError(CHANGED);
    } else if (read?.kind === "error" && read.error.code === "NOT_FOUND") {
      store.patch({ phase: "gone" });
    } else {
      store.patch({ phase: "ready" });
      setActionError(read ? reason(read) : UNEXPECTED);
    }
  }

  /** Ends a conflict by saving what is on the screen over the other draft. */
  function keepMine() {
    store.keepMine();
    void autosave.flush();
  }

  async function discard() {
    setActionError("");
    store.patch({ phase: "discarding" });
    const release = await autosave.hold();
    const result = await discardDraft().catch(() => null);
    if (result?.ok) {
      setFailure(null);
      await finish();
      return;
    }
    store.patch({ phase: "ready" });
    release();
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
    confirmPublish,
    overwrite,
    cancelPublish: () => setOverwrite(null),
    discard,
    keepMine,
  };
}

export type EditorSession = ReturnType<typeof useEditorSession>;
