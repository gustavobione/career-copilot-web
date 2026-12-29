import { getDraft, startDraft, type ProfileDraftView } from "@/lib/api/browser";
import { reason, UNEXPECTED } from "@/lib/api/failure";

export type OpenedDraft =
  | { ok: true; view: ProfileDraftView; existed: boolean }
  | { ok: false; message: string };

/** What "edit the profile" means: the review already there, else one started from the profile. */
export async function openProfileDraft(): Promise<OpenedDraft> {
  // One may have been started somewhere else: starting would erase it.
  const current = await getDraft().catch(() => null);
  if (current?.ok) return { ok: true, view: current.data, existed: true };
  if (!(current?.kind === "error" && current.error.code === "NOT_FOUND")) {
    return { ok: false, message: current ? reason(current) : UNEXPECTED };
  }
  const result = await startDraft("PROFILE").catch(() => null);
  if (result?.ok) return { ok: true, view: result.data, existed: false };
  return { ok: false, message: result ? reason(result) : UNEXPECTED };
}
