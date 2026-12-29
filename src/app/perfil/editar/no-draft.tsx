import Link from "next/link";
import { DiscardDialog } from "@/app/perfil/editar/discard-dialog";
import type { EditorSession } from "@/app/perfil/editar/use-editor-session";
import { ApiOffline } from "@/components/api-offline";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const importLink = (
  <Link href="/perfil/importar" className={buttonVariants({ variant: "outline" })}>
    Importar CVs
  </Link>
);

/** There is no draft to edit: none was started, or it could not be read. */
export function NoDraft({ session }: { session: EditorSession }) {
  const { failure, actionError } = session;
  if (failure?.kind === "offline") return <ApiOffline />;

  return (
    <div className="space-y-4">
      {(failure || actionError) && (
        <Alert variant="destructive">
          <AlertDescription className="wrap-anywhere">
            {actionError || failure?.error.message}
          </AlertDescription>
        </Alert>
      )}
      {failure ? (
        <div className="flex flex-wrap gap-2">
          {importLink}
          <DiscardDialog onDiscard={session.discard} />
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Nenhum rascunho em revisão</h2>
            </CardTitle>
            <CardDescription>Comece por um dos caminhos abaixo.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {session.hasProfile && <Button onClick={session.start}>Editar o perfil atual</Button>}
            {importLink}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
