/** The text of an item, as a row of a version shows it. */
export function ItemLines({ text }: { text: string }) {
  return (
    <p data-text className="wrap-anywhere">
      {text}
    </p>
  );
}
