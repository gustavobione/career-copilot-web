import { EditProfileButton } from "@/app/perfil/edit-profile-button";
import { ImportCvsLink } from "@/app/perfil/import-cvs-link";
import { ReviewNotice, ReviewUnread } from "@/app/perfil/review-notice";
import { YamlImport } from "@/app/perfil/yaml-import";
import { ApiOffline } from "@/components/api-offline";
import { ProfileSummary } from "@/components/profile-summary";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getProfile, getProfileDraft } from "@/lib/api/client";

export async function ProfileContent() {
  const [profile, draft] = await Promise.all([getProfile(), getProfileDraft()]);
  if (!profile.ok && profile.kind === "offline") return <ApiOffline />;

  const missing = !profile.ok && profile.error.code === "NOT_FOUND";
  const noDraft = !draft.ok && draft.kind === "error" && draft.error.code === "NOT_FOUND";
  // With a review open, "Continuar" is the main button and the others step back.
  const main = !draft.ok;

  // Each of these keeps its place in every state: React then keeps the YAML form, and its
  // success message, when the first import turns "no profile" into a summary.
  return (
    <div className="space-y-6">
      {draft.ok && <ReviewNotice />}
      {!draft.ok && !noDraft && <ReviewUnread />}
      {profile.ok ? (
        <ProfileSummary profile={profile.data}>
          {/* It would lead where "Continuar" does. */}
          {!draft.ok && <EditProfileButton />}
          <ImportCvsLink />
        </ProfileSummary>
      ) : missing ? (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Nenhum perfil ainda</h2>
            </CardTitle>
            <CardDescription>
              {draft.ok
                ? "O perfil é criado quando você salva a revisão."
                : "Envie os seus CVs em PDF: o Claude organiza e você confere antes de salvar."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ImportCvsLink main={main} />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          <Alert variant="destructive">
            <AlertDescription className="wrap-anywhere">
              Não foi possível carregar o perfil. {profile.error.message}
            </AlertDescription>
          </Alert>
          <ImportCvsLink main={main} />
        </div>
      )}
      <YamlImport replaces={!missing} />
    </div>
  );
}
