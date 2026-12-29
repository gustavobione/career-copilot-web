/** The text of an item, as a row of a version shows it. */
export function ItemLines({ text, noEnglish }: { text: string; noEnglish: boolean }) {
  return (
    <>
      <p data-text className="wrap-anywhere">
        {text}
      </p>
      {noEnglish && <p className="text-muted-foreground">Sem texto em inglês</p>}
    </>
  );
}
