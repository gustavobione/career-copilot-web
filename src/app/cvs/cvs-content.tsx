import Link from "next/link";
import { ApiOffline } from "@/components/api-offline";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { VariantList } from "@/components/variant-list";
import { listVariants } from "@/lib/api/client";
import { publicApiUrl } from "@/lib/api/public-url";

export async function CvsContent() {
  const result = await listVariants();

  if (!result.ok) {
    if (result.kind === "offline") return <ApiOffline />;
    return (
      <Alert variant="destructive">
        <AlertDescription className="wrap-anywhere">
          Não foi possível carregar os CVs. {result.error.message}
        </AlertDescription>
      </Alert>
    );
  }

  if (result.data.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardDescription>
            Nenhuma versão de CV ainda. Crie uma ao editar o perfil ou importe um CV em PDF.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/perfil" className={buttonVariants()}>
            Ir para o Perfil
          </Link>
        </CardContent>
      </Card>
    );
  }

  return <VariantList variants={result.data} apiUrl={publicApiUrl} />;
}
