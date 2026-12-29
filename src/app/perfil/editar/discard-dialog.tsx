import { useLayoutEffect, useState } from "react";
import { ConfirmDialog } from "@/components/profile-editor/confirm-dialog";
import { Button } from "@/components/ui/button";

export function DiscardDialog({ onDiscard, disabled }: { onDiscard: () => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  // The screen is kept while hidden: it must not come back with the question open.
  useLayoutEffect(() => () => setOpen(false), []);

  return (
    <>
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
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Descartar o rascunho?"
        description="A revisão será perdida. O perfil salvo continua como está."
        action="Descartar"
        onConfirm={() => {
          setOpen(false);
          onDiscard();
        }}
      />
    </>
  );
}
