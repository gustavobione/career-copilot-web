import { ApiOffline } from "@/components/api-offline";
import { ProfileImportForm } from "@/components/profile-import-form";
import { ProfileSummary } from "@/components/profile-summary";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getProfile } from "@/lib/api/client";

export async function ProfileContent() {
  const result = await getProfile();
  if (!result.ok && result.kind === "offline") return <ApiOffline />;

  const missing = !result.ok && result.error.code === "NOT_FOUND";

  // The import card must stay second in every state: React then keeps the form's state
  // (the success message) when the first import turns "no profile" into a summary.
  return (
    <div className="space-y-6">
      {result.ok ? (
        <ProfileSummary profile={result.data} />
      ) : missing ? (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Nenhum perfil ainda</h2>
            </CardTitle>
            <CardDescription>
              Importe um arquivo YAML para começar. Há um exemplo em{" "}
              <code className="font-mono wrap-anywhere">examples/profile.example.yaml</code>, no
              career-copilot-api.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <Alert variant="destructive">
          <AlertDescription className="wrap-anywhere">
            Não foi possível carregar o perfil. {result.error.message}
          </AlertDescription>
        </Alert>
      )}
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Importar YAML</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ProfileImportForm replaces={!missing} />
        </CardContent>
      </Card>
    </div>
  );
}
