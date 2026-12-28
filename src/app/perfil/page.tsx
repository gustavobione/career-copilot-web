import { Suspense } from "react";
import { ProfileContent } from "@/app/perfil/profile-content";
import { Skeleton } from "@/components/ui/skeleton";
import { screens } from "@/lib/nav";

export default function PerfilPage() {
  const Icon = screens.perfil.icon;
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-6">
      <div className="flex items-center gap-3">
        <Icon className="size-6 text-muted-foreground" aria-hidden />
        <h1 className="text-2xl font-semibold tracking-tight">{screens.perfil.label}</h1>
      </div>
      <Suspense fallback={<ProfileSkeleton />}>
        <ProfileContent />
      </Suspense>
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">Carregando perfil…</span>
      <Skeleton className="h-32 rounded-xl" />
      <Skeleton className="h-80 rounded-xl" />
    </div>
  );
}
