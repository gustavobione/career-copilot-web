import { Alert, AlertDescription } from "@/components/ui/alert";

export function ApiOffline() {
  return (
    <Alert variant="destructive">
      <AlertDescription>
        A API não está rodando. Inicie com{" "}
        <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">npm run dev</code> no
        career-copilot-api.
      </AlertDescription>
    </Alert>
  );
}
