import { ProfileEditor } from "@/app/perfil/editar/profile-editor";
import { getProfile, getProfileDraft } from "@/lib/api/client";

export async function EditContent() {
  const [draft, profile] = await Promise.all([getProfileDraft(), getProfile()]);
  const missing = !draft.ok && draft.kind === "error" && draft.error.code === "NOT_FOUND";
  // Always the editor, even on a failure: replacing it would lose what is not saved yet.
  return (
    <ProfileEditor
      page={{
        view: draft.ok ? draft.data : null,
        failure: draft.ok || missing ? null : draft,
        hasProfile: profile.ok,
      }}
    />
  );
}
