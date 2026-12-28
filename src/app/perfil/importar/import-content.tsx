import { CvImport } from "@/app/perfil/importar/cv-import";
import { ApiOffline } from "@/components/api-offline";
import { getProfile, getProfileDraft, type ApiResult } from "@/lib/api/client";

export async function ImportContent() {
  const [profile, draft] = await Promise.all([getProfile(), getProfileDraft()]);
  if (isOffline(profile) || isOffline(draft)) return <ApiOffline />;
  return (
    // One object, so that the screen can tell each new read from the one before.
    <CvImport
      page={{
        hasProfile: profile.ok || !isMissing(profile),
        hasDraft: draft.ok,
        // The editor reads the draft the same way, so it could not open it either.
        draftUnreadable: !draft.ok && !isMissing(draft),
      }}
    />
  );
}

function isOffline(result: ApiResult<unknown>) {
  return !result.ok && result.kind === "offline";
}

// Any other error means something is there to be replaced.
function isMissing(result: ApiResult<unknown>) {
  return !result.ok && result.kind === "error" && result.error.code === "NOT_FOUND";
}
