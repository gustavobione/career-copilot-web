import { Suspense } from "react";
import { EditContent } from "@/app/perfil/editar/edit-content";
import { ScreenHeader } from "@/components/screen-header";
import { Skeleton } from "@/components/ui/skeleton";
import { screens } from "@/lib/nav";

export default function EditarPage() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-6">
      <ScreenHeader screen={screens.perfil} title="Editar o perfil" />
      <Suspense fallback={<EditSkeleton />}>
        <EditContent />
      </Suspense>
    </div>
  );
}

function EditSkeleton() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Carregando o rascunho…</span>
      <Skeleton className="h-10 rounded-xl" />
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}
