import { ProfileImportForm } from "@/components/profile-import-form";

/** The other way in, closed until asked for. */
export function YamlImport({ replaces }: { replaces: boolean }) {
  return (
    <details className="rounded-xl ring-1 ring-foreground/10">
      <summary className="cursor-pointer rounded-xl px-4 py-3 font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        Importar YAML
      </summary>
      <div className="space-y-4 px-4 pt-1 pb-4">
        <p className="text-muted-foreground">
          Há um exemplo em{" "}
          <code className="font-mono wrap-anywhere">examples/profile.example.yaml</code>, no
          career-copilot-api.
        </p>
        <ProfileImportForm replaces={replaces} />
      </div>
    </details>
  );
}
