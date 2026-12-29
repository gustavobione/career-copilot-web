import { useState } from "react";
import type { DraftSource } from "@/lib/api/browser";

/** Where the CVs go: `DRAFT` adds to the review in progress, the others start one. */
export type Source = "DRAFT" | DraftSource;

/** What the page read on the server: a new object for every read. */
export type PageDraft = { hasProfile: boolean; hasDraft: boolean; draftUnreadable: boolean };

/**
 * What is known of the review in progress, and so where the CVs go. The review may be
 * saved or discarded on another screen while this one is kept, so the newest answer wins.
 */
export function useDraftChoice(page: PageDraft) {
  const { hasProfile, hasDraft: onPage, draftUnreadable } = page;
  const [picked, setPicked] = useState<Source | null>(null);
  /** What the browser learnt after the page was read; the next read replaces it. */
  const [newer, setNewer] = useState<boolean | null>(null);
  /** The review being added to was gone during a send. */
  const [lost, setLost] = useState(false);

  const [seen, setSeen] = useState(page);
  if (seen !== page) {
    setSeen(page);
    setNewer(null);
  }

  const hasDraft = newer ?? onPage;
  // Starting over erases the review, so it has to be chosen.
  const fallback: Source = hasDraft ? "DRAFT" : lost && hasProfile ? "PROFILE" : "EMPTY";
  const from = picked === null || (picked === "DRAFT" && !hasDraft) ? fallback : picked;

  return {
    hasDraft,
    /** There is a draft the editor could not open either. */
    unreadable: newer === null && draftUnreadable,
    from,
    picked,
    setFrom: setPicked,
    forgetPick: () => setPicked(null),
    /** A draft was started here; the next send adds to it unless chosen otherwise. */
    started() {
      setNewer(true);
      setLost(false);
      setPicked(null);
    },
    /** There is one this screen did not know of; the next send adds to it unless chosen otherwise. */
    found() {
      setNewer(true);
      setLost(false);
      setPicked(null);
    },
    gone() {
      setNewer(false);
      setLost(true);
      setPicked(null);
    },
  };
}
