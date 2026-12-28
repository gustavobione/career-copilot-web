import { ScreenHeader } from "@/components/screen-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { PlannedScreen } from "@/lib/nav";

export function ComingSoon({ screen, title }: { screen: PlannedScreen; title?: string }) {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-6">
      <ScreenHeader screen={screen} title={title}>
        <Badge variant="secondary">{screen.milestone}</Badge>
      </ScreenHeader>
      <Card>
        <CardHeader>
          <CardTitle>Em construção</CardTitle>
          <CardDescription>{screen.summary}</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {screen.features.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
