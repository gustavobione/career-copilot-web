import { Suspense } from "react";
import { ComingSoon } from "@/components/coming-soon";
import { screens } from "@/lib/nav";

async function Opportunity({ params }: { params: PageProps<"/oportunidades/[id]">["params"] }) {
  const { id } = await params;
  return <ComingSoon screen={screens.oportunidade} title={`Oportunidade ${id}`} />;
}

export default function OportunidadePage({ params }: PageProps<"/oportunidades/[id]">) {
  return (
    <Suspense fallback={<ComingSoon screen={screens.oportunidade} />}>
      <Opportunity params={params} />
    </Suspense>
  );
}
