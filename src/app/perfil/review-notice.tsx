import { cn } from "cn";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

/** A review was started and not saved yet. */
export function ReviewNotice() {
  return (
    <div
      role="note"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10"
    >
      <p>Você tem uma revisão em andamento.</p>
      <Link href="/perfil/editar" className={cn(buttonVariants())}>
        Continuar
      </Link>
    </div>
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
