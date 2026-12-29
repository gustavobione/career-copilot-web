/** The label of an English field, next to the Portuguese one it translates. */
export function EnglishLabel({ of }: { of: string }) {
  return (
    <>
      <span className="sr-only">{of}:</span> Em inglês
    </>
  );
}
