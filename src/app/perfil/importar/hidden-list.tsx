import type { CvText } from "@/lib/api/browser";

const KINDS: Record<CvText["hidden"][number]["kind"], string> = {
  NOME: "nome",
  EMAIL: "e-mail",
  TELEFONE: "telefone",
  DOCUMENTO: "documento",
  ENDERECO: "endereço",
  LOCAL: "cidade",
  LINK: "link",
  OUTRO: "outro",
};

/** What stays on the PC. These values are shown on this screen and nowhere else. */
export function HiddenList({ cv }: { cv: CvText }) {
  // The list sent also holds what may only be in the profile.
  const inText = cv.hidden.filter((item) => cv.text.includes(item.placeholder));
  return (
    <div className="space-y-2">
      {cv.identity.name ? (
        <p className="rounded-lg bg-muted px-2.5 py-2 font-medium wrap-anywhere">
          Nome encontrado: {cv.identity.name}
        </p>
      ) : (
        <p className="rounded-lg border border-destructive px-2.5 py-2 text-destructive">
          Nenhum nome foi achado. Se o seu nome está no texto, use “Ocultar também”.
        </p>
      )}
      {inText.length > 0 && (
        <details open>
          <summary className="cursor-pointer font-medium">Ocultado ({inText.length})</summary>
          <ul className="mt-1 space-y-1">
            {inText.map((item) => (
              <li key={item.placeholder} className="wrap-anywhere">
                <code className="font-mono">{item.placeholder}</code> {item.value}{" "}
                <span className="text-muted-foreground">({KINDS[item.kind]})</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
