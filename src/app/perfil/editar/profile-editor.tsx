"use client";

import { DraftForm } from "@/app/perfil/editar/draft-form";
import { NoDraft } from "@/app/perfil/editar/no-draft";
import { useEditorSession, type EditorPage } from "@/app/perfil/editar/use-editor-session";
import { EditorProvider } from "@/components/profile-editor/editor-store";

/** Reviews and completes the draft, saving as it goes, and publishes it as the profile. */
export function ProfileEditor({ page }: { page: EditorPage }) {
  const session = useEditorSession(page);
  return (
    <EditorProvider store={session.store}>
      {session.hasDraft ? <DraftForm session={session} /> : <NoDraft session={session} />}
    </EditorProvider>
  );
}
