import { cn } from "cn";
import { FileUp } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export function ImportCvsLink({ main = false }: { main?: boolean }) {
  return (
    <Link
      href="/perfil/importar"
      className={cn(buttonVariants({ variant: main ? "default" : "outline" }))}
    >
      <FileUp aria-hidden />
      Importar CVs em PDF
    </Link>
  );
}
