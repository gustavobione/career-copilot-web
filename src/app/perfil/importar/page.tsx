import { Suspense } from "react";
import { ImportContent } from "@/app/perfil/importar/import-content";
import { ScreenHeader } from "@/components/screen-header";
import { Skeleton } from "@/components/ui/skeleton";
import { screens } from "@/lib/nav";

export default function ImportarPage() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-6">
      <ScreenHeader screen={screens.perfil} title="Importar CVs" />
      <Suspense fallback={<ImportSkeleton />}>
        <ImportContent />
      </Suspense>
    </div>
  );
}

function ImportSkeleton() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Carregando…</span>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}
