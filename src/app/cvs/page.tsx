import { Suspense } from "react";
import { CvsContent } from "@/app/cvs/cvs-content";
import { ScreenHeader } from "@/components/screen-header";
import { Skeleton } from "@/components/ui/skeleton";
import { screens } from "@/lib/nav";

export default function CvsPage() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-6">
      <ScreenHeader screen={screens.cvs} />
      <Suspense fallback={<CvsSkeleton />}>
        <CvsContent />
      </Suspense>
    </div>
  );
}

function CvsSkeleton() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Carregando CVs…</span>
      <Skeleton className="h-28 rounded-xl" />
      <Skeleton className="h-28 rounded-xl" />
    </div>
  );
}
