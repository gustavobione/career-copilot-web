import { isConnected, type useClaudeStatus } from "@/app/perfil/importar/use-claude-status";
import { ApiOffline } from "@/components/api-offline";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CircleCheck } from "lucide-react";

/** Whether the owner's Claude can be used, and why not. */
export function ClaudeConnection({
  claude: { status, check, asked },
}: {
  claude: ReturnType<typeof useClaudeStatus>;
}) {
  if (isConnected(status)) {
    return (
      <p className="flex items-center gap-2 text-muted-foreground">
        <CircleCheck className="size-4 shrink-0" aria-hidden />
        <span>{status?.ok && status.data.message}</span>
      </p>
    );
  }
  const asking = status === null;
  return (
    <div className="space-y-2">
      {asking ? (
        <p className="text-muted-foreground">Verificando o Claude…</p>
      ) : !status.ok && status.kind === "offline" ? (
        <ApiOffline />
      ) : (
        <Alert variant="destructive">
          <AlertDescription className="wrap-anywhere">
            {status.ok ? status.data.message : status.error.message}
          </AlertDescription>
        </Alert>
      )}
      {(!asking || asked) && (
        // Keyed: the same button stays, and keeps the focus, while asking.
        <Button
          key="retry"
          variant="outline"
          onClick={check}
          disabled={asking}
          focusableWhenDisabled
          className="aria-disabled:opacity-50"
        >
          Tentar de novo
        </Button>
      )}
    </div>
  );
}
