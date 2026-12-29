/** An item as a row of a version: its text, and where it comes from. */
export function ItemLines({ text, origin }: { text: string; origin: string }) {
  return (
    <>
      <p data-text className="wrap-anywhere">
        {text}
      </p>
      {origin && <p className="text-muted-foreground wrap-anywhere">{origin}</p>}
    </>
  );
}
