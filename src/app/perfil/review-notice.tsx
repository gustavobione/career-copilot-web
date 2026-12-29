import { cn } from "cn";
import Link from "next/link";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";

/** A review was started and not saved yet. */
export function ReviewNotice() {
  return (
    <Alert role="note">
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3 text-foreground">
        <p>Você tem uma revisão em andamento.</p>
        <Link href="/perfil/editar" className={cn(buttonVariants())}>
          Continuar
        </Link>
      </AlertDescription>
    </Alert>
  );
}

/** Whether there is a review could not be told: the editor knows what to do then. */
export function ReviewUnread() {
  return (
    <p className="text-muted-foreground">
      Não consegui ver se há uma revisão em andamento.{" "}
      <Link href="/perfil/editar" className="text-foreground underline underline-offset-4">
        Abrir a revisão
      </Link>
    </p>
  );
}
