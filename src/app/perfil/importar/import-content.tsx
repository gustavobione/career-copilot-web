import { CvImport } from "@/app/perfil/importar/cv-import";
import { ApiOffline } from "@/components/api-offline";
import { getProfile, getProfileDraft, type ApiResult } from "@/lib/api/client";

export async function ImportContent() {
  const [profile, draft] = await Promise.all([getProfile(), getProfileDraft()]);
  if (isOffline(profile) || isOffline(draft)) return <ApiOffline />;
  return <CvImport hasProfile={exists(profile)} hasDraft={exists(draft)} />;
}

function isOffline(result: ApiResult<unknown>) {
  return !result.ok && result.kind === "offline";
}

// Any error other than "not found" means something is there to be replaced.
function exists(result: ApiResult<unknown>) {
  return result.ok || (result.kind === "error" && result.error.code !== "NOT_FOUND");
}
