// The server and the screen, as the specs of the editor see them. Each spec mocks the modules.
import { Activity } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, vi } from "vitest";
import { profileChangedAction } from "@/app/perfil/actions";
import { ProfileEditor } from "@/app/perfil/editar/profile-editor";
import type { EditorPage } from "@/app/perfil/editar/use-editor-session";
import { view } from "@/components/profile-editor/test-data";
import {
  discardDraft,
  getDraft,
  getProfile,
  publishDraft,
  saveDraft,
  startDraft,
  type ApiError,
  type Profile,
  type ProfileDraft,
  type ProfileDraftView,
} from "@/lib/api/browser";

export const read = vi.mocked(getDraft);
export const save = vi.mocked(saveDraft);
export const start = vi.mocked(startDraft);
export const discard = vi.mocked(discardDraft);
export const publish = vi.mocked(publishDraft);
export const readProfile = vi.mocked(getProfile);
export const changed = vi.mocked(profileChangedAction);

/** The server's draft, as the mocks keep it. */
export const server: { draft: ProfileDraftView | null } = { draft: null };

export function failure(code: ApiError["code"], message: string, status = 500, issues?: ApiError["issues"]) {
  return { ok: false, kind: "error", status, error: { code, message, issues } } as const;
}
export const missing = failure("NOT_FOUND", "Nenhum rascunho em andamento.", 404);
export const changedElsewhere = failure("CONFLICT", "O rascunho mudou em outro lugar.", 409);

let versions = 1;
const nextVersion = () => `v${++versions}`;

/** Another tab, or an import: it writes to the server without this screen knowing. */
export function elsewhere(change: (draft: ProfileDraft) => void) {
  const draft = structuredClone(server.draft!.draft);
  change(draft);
  server.draft = { draft, issues: server.draft!.issues, version: nextVersion() };
}
export const rename = (name: string) => elsewhere((draft) => (draft.profile.identity.name = name));

/** The API's part of a save: it only writes over the version it has. */
export async function write(version: string, draft: ProfileDraft) {
  if (!server.draft) return missing;
  if (server.draft.version !== version) return changedElsewhere;
  server.draft = { draft: structuredClone(draft), issues: server.draft.issues, version: nextVersion() };
  return { ok: true as const, data: structuredClone(server.draft) };
}

/** A server with a draft that behaves like the API. */
export function serve() {
  server.draft = view();
  read.mockImplementation(async () => (server.draft ? { ok: true, data: structuredClone(server.draft) } : missing));
  save.mockImplementation(write);
  start.mockImplementation(async () => ({ ok: true, data: (server.draft = view()) }));
  discard.mockImplementation(async () => {
    server.draft = null;
    return { ok: true, data: undefined };
  });
  publish.mockImplementation(async (version) => {
    if (!server.draft) return missing;
    if (server.draft.version !== version) return changedElsewhere;
    server.draft = null;
    return { ok: true, data: {} as Profile };
  });
  // No profile yet: publishing does not ask first.
  readProfile.mockResolvedValue(failure("NOT_FOUND", "Nenhum perfil cadastrado.", 404));
  changed.mockResolvedValue();
}

export const page = (props: Partial<EditorPage> = {}): EditorPage => ({
  view: server.draft && structuredClone(server.draft),
  failure: null,
  hasProfile: true,
  ...props,
});
export const shown = (props: EditorPage, mode: "visible" | "hidden" = "visible") => (
  <Activity mode={mode}>
    <ProfileEditor page={props} />
  </Activity>
);

export async function setup(props: Partial<EditorPage> = {}) {
  const user = userEvent.setup();
  const first = page(props);
  const result = render(shown(first));
  await act(async () => {});
  /** What Next.js does when the owner leaves for another screen, and comes back. */
  const leave = () => act(async () => result.rerender(shown(first, "hidden")));
  const back = () => act(async () => result.rerender(shown(first)));
  return { user, leave, back, ...result };
}

export const button = (name: RegExp | string) => screen.getByRole("button", { name });
export const name = () => screen.getByRole("textbox", { name: "Nome" });
export const saveState = () => screen.getByTestId("save-state");
export const saved = () => waitFor(() => expect(saveState()).toHaveTextContent("Rascunho salvo"), { timeout: 3000 });
export const publishButton = () => button("Salvar perfil");

