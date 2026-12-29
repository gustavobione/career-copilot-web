import { cn } from "cn";
import { Download } from "lucide-react";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Profile } from "@/lib/api/client";
import { publicApiUrl } from "@/lib/api/public-url";

/** The profile in numbers; `children` are what can be done with it, the main one first. */
export function ProfileSummary({ profile, children }: { profile: Profile; children?: ReactNode }) {
  const counts = [
    ["Experiências", profile.experiences.length],
    ["Projetos", profile.projects.length],
    ["Skills", profile.skills.length],
    ["Versões de CV", profile.variants.length],
  ] as const;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="wrap-anywhere">
          <h2>{profile.identity.name}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {counts.map(([label, count]) => (
            <div key={label}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{count}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-start gap-2">
          {children}
          <a
            href={`${publicApiUrl}/profile/export`}
            // `cn` merges the classes, as <Button> does: without it the outline has no border.
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <Download aria-hidden />
            Exportar YAML
          </a>
        </div>
      </CardContent>
    </Card>
  );
}
