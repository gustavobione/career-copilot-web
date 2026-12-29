import { useLayoutEffect, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export function DiscardDialog({ onDiscard, disabled }: { onDiscard: () => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  // The screen is kept while hidden: it must not come back with the question open.
  useLayoutEffect(() => () => setOpen(false), []);

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <Button
        variant="ghost"
        onClick={() => setOpen(true)}
        disabled={disabled}
        // Keeps the focus while the draft is being saved or discarded.
        focusableWhenDisabled
        className="aria-disabled:opacity-50"
      >
        Descartar rascunho
      </Button>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Descartar o rascunho?</AlertDialogTitle>
          <AlertDialogDescription>
            A revisão será perdida. O perfil salvo continua como está.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => {
              setOpen(false);
              onDiscard();
            }}
          >
            Descartar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
