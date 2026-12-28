import { isConnected, type ClaudeStatus } from "@/app/perfil/importar/use-claude-status";
import { ApiOffline } from "@/components/api-offline";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CircleCheck } from "lucide-react";

/** Whether the owner's Claude can be used, and why not. */
export function ClaudeConnection({
  status,
  onRetry,
}: {
  status: ClaudeStatus;
  onRetry: () => void;
}) {
  if (status === null) return <p className="text-muted-foreground">Verificando o Claude…</p>;
  if (isConnected(status)) {
    return (
      <p className="flex items-center gap-2 text-muted-foreground">
        <CircleCheck className="size-4 shrink-0" aria-hidden />
        <span>{status.ok && status.data.message}</span>
      </p>
    );
  }
  return (
    <div className="space-y-2">
      {!status.ok && status.kind === "offline" ? (
        <ApiOffline />
      ) : (
        <Alert variant="destructive">
          <AlertDescription className="wrap-anywhere">
            {status.ok ? status.data.message : status.error.message}
          </AlertDescription>
        </Alert>
      )}
      <Button variant="outline" onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  );
}
