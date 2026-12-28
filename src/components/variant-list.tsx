import { cn } from "cn";
import { ExternalLink, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Variant } from "@/lib/api/client";

export function VariantList({ variants, apiUrl }: { variants: Variant[]; apiUrl: string }) {
  return (
    <ul className="space-y-4">
      {variants.map((variant) => (
        <li key={variant.id}>
          <VariantCard variant={variant} url={`${apiUrl}/resumes/variants/${variant.id}`} />
        </li>
      ))}
    </ul>
  );
}

function VariantCard({ variant, url }: { variant: Variant; url: string }) {
  // Screen readers need to tell the links of one variant from another's.
  // The space stays outside the hidden span, or it is trimmed out of the accessible name.
  const context = <> <span className="sr-only">de {variant.name}, em nova aba</span></>;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <CardTitle className="min-w-0 wrap-anywhere">
            <h2>{variant.name}</h2>
          </CardTitle>
          {/* "pt-BR" → "PT": the primary subtag, so a new language needs nothing here. */}
          <Badge variant="secondary">{variant.lang.split("-")[0].toUpperCase()}</Badge>
        </div>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <a href={`${url}/pdf`} target="_blank" rel="noreferrer" className={cn(buttonVariants())}>
          <FileText aria-hidden />
          Abrir PDF
          {context}
        </a>
        <a
          href={`${url}/html`}
          target="_blank"
          rel="noreferrer"
          // `cn` merges the classes, as <Button> does: without it the outline has no border.
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          <ExternalLink aria-hidden />
          Ver HTML
          {context}
        </a>
      </CardContent>
    </Card>
  );
}
