import type { ComponentProps } from "react";
import { cn } from "cn";
import { Download } from "lucide-react";
import { ConfirmDialog } from "@/components/profile-editor/confirm-dialog";
import { buttonVariants } from "@/components/ui/button";
import { publicApiUrl } from "@/lib/api/public-url";

/** The question before the review takes the place of the profile. */
export function OverwriteDialog({
  question,
  onCancel,
  onConfirm,
  finalFocus,
}: {
  question: { readable: boolean } | null;
  onCancel: () => void;
  onConfirm: () => void;
  finalFocus: ComponentProps<typeof ConfirmDialog>["finalFocus"];
}) {
  return (
    <ConfirmDialog
      open={Boolean(question)}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
      title="Salvar por cima do perfil atual?"
      description="O perfil inteiro é trocado pelo desta revisão."
      action="Salvar perfil"
      onConfirm={onConfirm}
      finalFocus={finalFocus}
    >
      {question?.readable ? (
        // A plain link: the API answers with a file, so the question stays open.
        <a
          href={`${publicApiUrl}/profile/export`}
          className={cn(buttonVariants({ variant: "outline" }), "justify-self-start")}
        >
          <Download aria-hidden />
          Baixar o perfil atual (YAML)
        </a>
      ) : (
        <p className="text-center text-sm text-muted-foreground sm:text-left">
          Não consegui ler o perfil atual, então não dá para baixá-lo.
        </p>
      )}
    </ConfirmDialog>
  );
}
